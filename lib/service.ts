import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import { categories, isClosed, type Answers, type Draft, type Question } from './domain'
import { updateState } from './db'
import { attachmentIds, type Attachment } from './attachment-types'
import { deliveryProvider, paymentProvider, quote } from './providers'

const assert = (valid: unknown, message: string) => { if (!valid) throw new Error(message) }
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max
const validId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
export function httpsUrl(url: string) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
  } catch { return false }
}
function validate(d: Draft) {
  assert(d && validId(d.id), '설문 식별자가 올바르지 않습니다.')
  assert(text(d.title, 120) && text(d.description, 1500) && categories.includes(d.category), '제목, 설명, 카테고리를 확인해 주세요.')
  assert(Number.isInteger(d.minutes) && d.minutes > 0 && d.minutes <= 180, '예상 소요 시간은 1~180분으로 입력해 주세요.')
  assert(typeof d.deadline === 'string' && Date.parse(d.deadline) > Date.now(), '미래 마감 일시를 선택해 주세요.')
  assert(d.mode === 'external' || d.mode === 'internal', '등록 방식을 선택해 주세요.')
  if (d.mode === 'external') {
    assert(typeof d.url === 'string' && d.url.length <= 2048 && httpsUrl(d.url), '유효한 HTTPS 주소를 입력해 주세요.')
    return
  }
  assert(Array.isArray(d.questions) && d.questions.length > 0 && d.questions.length <= 50, '문항을 1~50개 추가해 주세요.')
  assert(new Set(d.questions.map(q => q?.id)).size === d.questions.length, '문항 식별자가 중복되었습니다.')
  for (const q of d.questions) {
    assert(q && validId(q.id) && text(q.title, 200) && ['short', 'long', 'radio', 'check'].includes(q.type) && typeof q.required === 'boolean', '문항 유형과 질문을 확인해 주세요.')
    if (q.type === 'radio' || q.type === 'check') {
      assert(Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 20 && q.options.every(o => text(o, 150)) && new Set(q.options).size === q.options.length, '서로 다른 보기를 2~20개 입력해 주세요.')
    }
  }
}
function cleanQuestion(q: Question): Question {
  return { id: q.id, type: q.type, title: q.title.trim(), required: q.required, options: ['radio', 'check'].includes(q.type) ? q.options : [] }
}
function validateAnswers(questions: Question[], values: unknown): Answers {
  assert(values && typeof values === 'object' && !Array.isArray(values), '응답을 확인해 주세요.')
  const record = values as Answers
  return Object.fromEntries(questions.map(q => {
    const value = Object.hasOwn(record, q.id) ? record[q.id] : q.type === 'check' ? [] : ''
    const error = '응답을 확인해 주세요. ' + q.title
    if (q.type === 'check') {
      assert(Array.isArray(value) && value.every(v => q.options.includes(v)) && new Set(value).size === value.length && (!q.required || value.length), error)
      return [q.id, value]
    }
    assert(typeof value === 'string', error)
    const answer = (value as string).trim()
    assert(!q.required || answer, error)
    assert(q.type === 'radio' ? (!answer || q.options.includes(answer)) : answer.length <= (q.type === 'short' ? 500 : 5000), error)
    return [q.id, answer]
  }))
}
type User = { id: string; email: string }
export async function publish(user: User, draft: Draft, outcome: string) {
  return updateState(async (state, query) => {
    const previous = state.surveys.find(s => s.id === draft?.id)
    if (previous) {
      assert(previous.owner === user.id, '이미 사용 중인 설문 식별자입니다.')
      return { id: previous.id }
    }
    validate(draft)
    const order = quote(draft.prize, draft.winners)
    await paymentProvider.confirm(outcome)
    const ids = attachmentIds(draft.attachments)
    const attachments: Attachment[] = []
    for (const attachment of ids) {
      const { rows } = await query(
        'UPDATE sulmon_private.survey_attachments SET survey_id = $1 WHERE id = $2 AND owner = $3 AND survey_id IS NULL RETURNING id, name, kind',
        [draft.id, attachment, user.id],
      )
      if (!rows.length) throw new Error('첨부 자료를 찾을 수 없습니다. 삭제 후 다시 올려 주세요.')
      attachments.push(rows[0] as Attachment)
    }
    const { id, title, category, description, minutes, deadline, mode, url, questions, prize, winners } = draft
    state.surveys.push({
      id, title: title.trim(), category, attachments, description: description.trim(), minutes, deadline: new Date(deadline).toISOString(),
      mode, url: mode === 'external' ? url : '', questions: mode === 'internal' ? questions.map(cleanQuestion) : [], prize, winners,
      owner: user.id, created: new Date().toISOString(), entries: [], order: { ...order, status: '테스트 결제 완료' }
    })
    await query("DELETE FROM sulmon_private.survey_archive WHERE owner = $1 AND kind = 'draft' AND id = $2", [user.id, id])
    return { id }
  })
}
export async function enter(user: User, id: string, answers: unknown) {
  return updateState(state => {
    const s = state.surveys.find(s => s.id === id)
    if (!s || isClosed(s)) throw new Error('모집이 마감되었거나 설문이 없습니다.')
    assert(!s.entries.some(e => e.user === user.id), '이미 응모한 설문입니다.')
    const status = s.mode === 'external' ? '본인 신고 완료' : '승인'
    s.entries.push({ id: randomUUID(), user: user.id, email: user.email, status, created: new Date().toISOString(), answers: s.mode === 'internal' ? validateAnswers(s.questions, answers) : {} })
    return { status }
  })
}
export async function manage(user: User, id: string, action: string, entryId?: string) {
  return updateState(async state => {
    const s = state.surveys.find(s => s.id === id && s.owner === user.id)
    if (!s) throw new Error('이 설문을 관리할 권한이 없습니다.')
    if (s.draw) return s.draw
    if (action === 'approve') {
      const entry = s.entries.find(e => e.id === entryId)
      if (!entry || s.mode !== 'external') throw new Error('승인할 응모를 찾을 수 없습니다.')
      entry.status = '승인'
      return { status: entry.status }
    }
    if (action !== 'draw' || !isClosed(s)) throw new Error('마감 후에만 추첨할 수 있습니다.')
    const eligible = s.entries.filter(e => e.status === '승인').map(e => e.id)
    const winners = []
    while (eligible.length && winners.length < s.winners) winners.push(eligible.splice(randomInt(eligible.length), 1)[0])
    s.draw = { winners, delivery: await deliveryProvider.send(), created: new Date().toISOString() }
    return s.draw
  })
}
