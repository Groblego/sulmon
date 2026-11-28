import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import { categories, hasChoices, isClosed, isSingleChoice, type Answer, type Answers, type Draft, type Question, type Quote } from './domain'
import { questionTypes } from './survey-workspace'
import { archiveQuery, updateState, type Query, type Stored } from './db'
import { attachmentIds, type Attachment } from './attachment-types'
import { deliveryProvider, paymentProvider, quote } from './providers'

const assert = (valid: unknown, message: string) => { if (!valid) throw new Error(message) }
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max
const validId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
function validate(d: Draft) {
  assert(d && validId(d.id), '설문 식별자가 올바르지 않습니다.')
  assert(text(d.title, 120) && text(d.description, 1500) && categories.includes(d.category), '제목, 설명, 카테고리를 확인해 주세요.')
  assert(Number.isInteger(d.minutes) && d.minutes > 0 && d.minutes <= 180, '예상 소요 시간은 1~180분으로 입력해 주세요.')
  assert(typeof d.deadline === 'string' && Date.parse(d.deadline) > Date.now(), '미래 마감 일시를 선택해 주세요.')
  if (d.mode === 'external' && !d.questions?.length) {
    throw new Error('링크만으로는 게시할 수 없습니다. 등록 화면을 새로고침하고 Google Forms 가져오기를 눌러 문항을 확인해 주세요.')
  }
  assert(Array.isArray(d.questions) && d.questions.length > 0 && d.questions.length <= 50, '문항을 1~50개 추가해 주세요.')
  assert(new Set(d.questions.map(q => q?.id)).size === d.questions.length, '문항 식별자가 중복되었습니다.')
  for (const q of d.questions) {
    assert(q && validId(q.id) && text(q.title, 200) && Object.hasOwn(questionTypes, q.type) && typeof q.required === 'boolean', '문항 유형과 질문을 확인해 주세요.')
    assert(q.importIssue === undefined, 'Google Forms에서 가져온 검토 필요 항목을 먼저 확인해 주세요.')
    assert(q.description === undefined || (typeof q.description === 'string' && q.description.length <= 1000), '문항 설명을 확인해 주세요.')
    assert(q.allowOther === undefined || (typeof q.allowOther === 'boolean' && ['radio', 'check'].includes(q.type)), '기타 보기 설정을 확인해 주세요.')
    if (hasChoices(q.type)) {
      assert(Array.isArray(q.options) && q.options.length + Number(!!q.allowOther) >= 2 && q.options.length + Number(!!q.allowOther) <= 20 && q.options.every(o => text(o, 150)) && new Set(q.options).size === q.options.length, '서로 다른 보기를 2~20개 입력해 주세요.')
    }
  }
  assert(d.questions.some(q => q.type !== 'info'), '응답 문항을 하나 이상 추가해 주세요.')
}
function cleanQuestion(q: Question): Question {
  return { id: q.id, type: q.type, title: q.title.trim(), ...(q.description?.trim() && { description: q.description.trim() }), required: q.type !== 'info' && q.required, ...(q.allowOther && { allowOther: true }), options: hasChoices(q.type) ? q.options : [] }
}
function validateAnswers(questions: Question[], values: unknown): Answers {
  assert(values && typeof values === 'object' && !Array.isArray(values), '응답을 확인해 주세요.')
  const record = values as Answers
  const answers = Object.fromEntries(questions.filter(q => q.type !== 'info').map<[string, Answer]>(q => {
    const value = Object.hasOwn(record, q.id) ? record[q.id] : q.type === 'check' ? [] : ''
    const error = '응답을 확인해 주세요. ' + q.title
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      assert(q.allowOther && (q.type === 'radio' || q.type === 'check') &&
        typeof value.other === 'string' && value.other.trim().length > 0 && value.other.trim().length <= 500 &&
        Array.isArray(value.choices) && value.choices.every(choice => q.options.includes(choice)) &&
        new Set(value.choices).size === value.choices.length && (q.type !== 'radio' || !value.choices.length),
      '기타 응답을 확인해 주세요. ' + q.title)
      return [q.id, { other: value.other.trim(), choices: value.choices }]
    }
    if (q.type === 'check') {
      assert(Array.isArray(value) && value.every(v => q.options.includes(v)) && new Set(value).size === value.length && (!q.required || value.length), error)
      return [q.id, value]
    }
    assert(typeof value === 'string', error)
    const answer = q.type === 'dropdown' ? value as string : (value as string).trim()
    assert(!q.required || answer, error)
    assert(isSingleChoice(q.type) ? (!answer || q.options.includes(answer)) : answer.length <= (q.type === 'short' ? 500 : 5000), error)
    return [q.id, answer]
  }))
  assert(Object.values(answers).some(answer => typeof answer === 'object' && !Array.isArray(answer) ? Boolean(answer.other) : answer.length > 0), '응모하려면 문항에 하나 이상 응답해 주세요.')
  return answers
}
type User = { id: string; email: string }
async function publishSurvey(surveys: Stored[], query: Query, user: User, draft: Draft, order: Quote, checkoutId?: string) {
  const previous = surveys.find(s => s.id === draft?.id)
  if (previous) {
    assert(previous.owner === user.id, '이미 사용 중인 설문 식별자입니다.')
    assert(!previous.unpublishedAt, '공개를 내린 설문입니다. 새 설문을 등록해 주세요.')
    return { id: previous.id }
  }
  validate(draft)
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
  const { id, title, category, description, minutes, deadline, questions, prize, winners } = draft
  surveys.push({
    id, title: title.trim(), category, attachments, description: description.trim(), minutes, deadline: new Date(deadline).toISOString(),
    mode: 'internal', url: '', questions: questions.map(cleanQuestion), prize, winners,
    owner: user.id, created: new Date().toISOString(), entries: [], order: { ...order, status: '테스트 결제 완료', ...(checkoutId && { checkoutId }) }
  })
  await query("DELETE FROM sulmon_private.survey_archive WHERE owner = $1 AND kind = 'draft' AND id = $2", [user.id, id])
  return { id }
}

export async function publish(user: User, draft: Draft, outcome: string) {
  return updateState(async (state, query) => {
    const existing = state.surveys.find(s => s.id === draft?.id)
    if (existing) return publishSurvey(state.surveys, query, user, draft, existing.order)
    validate(draft)
    const order = quote(draft.prize, draft.winners)
    await paymentProvider.confirm(outcome)
    return publishSurvey(state.surveys, query, user, draft, order)
  })
}

export async function prepareCheckout(user: User, draft: Draft) {
  validate(draft)
  attachmentIds(draft.attachments)
  const order = quote(draft.prize, draft.winners)
  const checkoutId = randomUUID()
  await archiveQuery(
    `INSERT INTO sulmon_private.survey_checkout (id, owner, draft, quote, status)
     VALUES ($1, $2, $3, $4, 'pending')`,
    [checkoutId, user.id, JSON.stringify(draft), JSON.stringify(order)],
  )
  return { checkoutId, quote: order }
}

export async function completeTestCheckout(user: User, id: unknown, outcome: unknown) {
  assert(typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id), '결제 주문을 확인해 주세요.')
  assert(outcome === 'success' || outcome === 'failure' || outcome === 'cancel', '테스트 결제 결과를 확인해 주세요.')
  const result = await updateState(async (state, query) => {
    const { rows: [checkout] } = await query(
      'SELECT draft, quote, status FROM sulmon_private.survey_checkout WHERE id = $1 AND owner = $2 FOR UPDATE',
      [id, user.id],
    )
    if (!checkout) throw new Error('결제 주문을 찾을 수 없습니다.')
    const draft = checkout.draft as Draft
    if (checkout.status === 'paid') return { id: draft.id }
    if (outcome !== 'success') {
      const message = outcome === 'cancel' ? '테스트 결제가 취소되었습니다.' : '테스트 결제에 실패했습니다. 다시 시도해 주세요.'
      await query('UPDATE sulmon_private.survey_checkout SET status = $2, updated = now() WHERE id = $1',
        [id, outcome === 'cancel' ? 'cancelled' : 'failed'])
      return { error: message }
    }
    const previous = state.surveys.find(survey => survey.id === draft.id && survey.owner === user.id)
    if (previous) {
      assert(!previous.unpublishedAt, '공개를 내린 설문입니다. 새 설문을 등록해 주세요.')
      return { id: previous.id }
    }
    await paymentProvider.confirm('success')
    const published = await publishSurvey(state.surveys, query, user, draft, checkout.quote as Quote, id as string)
    await query("UPDATE sulmon_private.survey_checkout SET status = 'paid', updated = now() WHERE id = $1", [id])
    return published
  })
  if ('error' in result) throw new Error(result.error)
  return result
}
export async function enter(user: User, id: string, answers: unknown) {
  return updateState(state => {
    const s = state.surveys.find(s => s.id === id)
    if (!s || s.unpublishedAt || isClosed(s)) throw new Error('모집이 마감되었거나 설문이 없습니다.')
    assert(!s.entries.some(e => e.user === user.id), '이미 응모한 설문입니다.')
    assert(s.mode === 'internal', '이 외부 설문은 새 응모를 받지 않습니다.')
    const validated = validateAnswers(s.questions, answers)
    const status = '승인'
    s.entries.push({ id: randomUUID(), user: user.id, email: user.email, status, created: new Date().toISOString(), answers: validated })
    return { status }
  })
}
export async function unpublish(user: User, id: string) {
  return updateState(state => {
    const survey = state.surveys.find(s => s.id === id && s.owner === user.id)
    if (!survey) throw new Error('이 설문의 공개를 내릴 권한이 없습니다.')
    survey.unpublishedAt ??= new Date().toISOString()
    return {}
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
