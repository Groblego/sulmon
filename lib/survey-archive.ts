import 'server-only'
import { categories, prizes, type Draft } from './domain'
import { archiveQuery } from './db'
import { attachmentIds } from './attachment-types'
import { maxQuestions, questionTypes, type PromptResult, type SavedItem, type SurveyWorkspace } from './survey-workspace'

const validId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
const boundedText = (value: unknown, max: number) => typeof value === 'string' && value.length <= max

function normalizeDraft(draft: Draft): Draft {
  if (!draft || !validId(draft.id) || !boundedText(draft.title, 120) ||
      !categories.includes(draft.category) || !boundedText(draft.description, 1500) ||
      !Number.isInteger(draft.minutes) || draft.minutes < 0 || draft.minutes > 180 ||
      !boundedText(draft.deadline, 40) || (draft.deadline && !Number.isFinite(Date.parse(draft.deadline))) ||
      !['internal', 'external'].includes(draft.mode) || !boundedText(draft.url, 2048) ||
      !Object.hasOwn(prizes, draft.prize) || !Number.isInteger(draft.winners) ||
      draft.winners < 0 || draft.winners > 1000 || !Array.isArray(draft.questions) ||
      draft.questions.length > maxQuestions) throw new Error('임시 설문 입력을 확인해 주세요.')

  const { id, title, category, description, minutes, deadline, mode, url, prize, winners } = draft
  const questions = draft.questions.map(q => {
    if (!q || !validId(q.id) || !boundedText(q.title, 200) || !Object.hasOwn(questionTypes, q.type) ||
        (q.importIssue !== undefined && !boundedText(q.importIssue, 300)) ||
        (q.description !== undefined && !boundedText(q.description, 1000)) || typeof q.required !== 'boolean' || !Array.isArray(q.options) ||
        (q.allowOther !== undefined && (typeof q.allowOther !== 'boolean' || !['radio', 'check'].includes(q.type))) ||
        q.options.length + Number(!!q.allowOther) > 20 || !q.options.every(o => boundedText(o, 150))) {
      throw new Error('임시 설문 문항을 확인해 주세요.')
    }
    return { id: q.id, title: q.title, ...(q.importIssue !== undefined && { importIssue: q.importIssue }), ...(q.description !== undefined && { description: q.description }), type: q.type, required: q.required, ...(q.allowOther && { allowOther: true }), options: q.options }
  })
  if (new Set(questions.map(q => q.id)).size !== questions.length) throw new Error('문항 식별자가 중복되었습니다.')
  const ids = attachmentIds(draft.attachments)
  const attachments = ids.map((attachmentId, index) => {
    const item = draft.attachments![index]
    if (!boundedText(item.name, 160) || !['image', 'video', 'file'].includes(item.kind)) throw new Error('첨부 자료를 확인해 주세요.')
    return { id: attachmentId, name: item.name, kind: item.kind }
  })
  return { id, title, category, description, minutes, deadline, mode, url, prize, winners, questions, attachments }
}

export async function saveDraft(owner: string, draft: Draft) {
  const data = normalizeDraft(draft)
  return saveItem(owner, 'draft', data.id, data)
}

export async function saveItem<T extends Draft | PromptResult>(owner: string, kind: 'draft' | 'prompt', id: string, data: T): Promise<SavedItem<T>> {
  const { rows } = await archiveQuery(
    `INSERT INTO sulmon_private.survey_archive (owner, kind, id, data)
     SELECT $1, $2, $3, $4::jsonb
     WHERE $2 <> 'draft' OR NOT EXISTS (
       SELECT 1 FROM (SELECT data FROM sulmon_private.state WHERE id = 1 FOR SHARE) AS current_state
       CROSS JOIN LATERAL jsonb_array_elements(current_state.data->'surveys') AS survey
       WHERE survey->>'id' = $3
     )
     ON CONFLICT (owner, kind, id) DO UPDATE SET data = EXCLUDED.data, updated = now()
     RETURNING updated`,
    [owner, kind, id, JSON.stringify(data)],
  )
  if (!rows.length) throw new Error('이미 게시된 설문입니다. 내 설문에서 확인해 주세요.')
  return { id, data, updated: new Date(String(rows[0].updated)).toISOString() }
}

export async function loadWorkspace(owner: string): Promise<SurveyWorkspace> {
  const { rows } = await archiveQuery(
    `SELECT kind, id, data, updated FROM sulmon_private.survey_archive
     WHERE owner = $1 AND kind IN ('draft', 'prompt') ORDER BY updated DESC, id`, [owner],
  )
  const workspace: SurveyWorkspace = { drafts: [], prompts: [] }
  for (const row of rows) {
    const item = { id: row.id as string, updated: new Date(String(row.updated)).toISOString() }
    if (row.kind === 'draft') workspace.drafts.push({ ...item, data: row.data as Draft })
    else workspace.prompts.push({ ...item, data: row.data as PromptResult })
  }
  return workspace
}

export async function deleteItem(owner: string, kind: unknown, id: unknown) {
  if ((kind !== 'draft' && kind !== 'prompt') || !validId(id)) throw new Error('저장 항목을 확인해 주세요.')
  await archiveQuery('DELETE FROM sulmon_private.survey_archive WHERE owner = $1 AND kind = $2 AND id = $3', [owner, kind, id])
  return {}
}

export async function reserveGeneration(owner: string) {
  const day = new Date().toISOString().slice(0, 10)
  const { rows } = await archiveQuery(
    `INSERT INTO sulmon_private.survey_archive AS quota (owner, kind, id, data)
     VALUES ($1, 'quota', 'daily', jsonb_build_object('day', $2::text, 'count', 1))
     ON CONFLICT (owner, kind, id) DO UPDATE SET
       data = jsonb_build_object('day', $2::text, 'count',
         CASE WHEN quota.data->>'day' = $2 THEN (quota.data->>'count')::int + 1 ELSE 1 END)
     WHERE quota.data->>'day' <> $2 OR (quota.data->>'count')::int < 20
     RETURNING id`, [owner, day],
  )
  if (!rows.length) throw new Error('오늘의 GPT 문항 생성 요청 한도(20회)에 도달했습니다.')
}
