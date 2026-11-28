import 'server-only'
import { randomUUID } from 'node:crypto'
import { hasChoices } from './domain'
import { reserveGeneration, saveItem } from './survey-archive'
import { maxGeneratedQuestions, maxPromptLength, answerQuestionTypes, type SuggestedQuestion } from './survey-workspace'

const instructions = [
  '당신은 설문 문항 편집 도우미입니다. 사용자가 요청한 문항 수를 정확히 맞추세요.',
  '질문 초안에서 의도를 보존하고 중립적이고 자연스러운 문장으로 작성하세요. 별도 언어 요청이 없으면 한국어로 작성하세요.',
  'short는 단답, long은 서술, radio는 단일 선택, check는 복수 선택, dropdown은 목록에서 하나를 고르는 드롭다운입니다.',
  '객관식, 복수 선택, 드롭다운은 서로 다른 보기 2~8개를 제공합니다. 만족도는 순서가 있는 5점 척도를 권장합니다.',
  '주관식 보기는 빈 배열로 설정하세요. 질문은 최대 200자, 보기는 최대 150자입니다.',
].join(' ')

const schema = {
  type: 'object', additionalProperties: false, required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['title', 'type', 'required', 'options'],
        properties: {
          title: { type: 'string' },
          type: { type: 'string', enum: Object.keys(answerQuestionTypes) },
          required: { type: 'boolean' },
          options: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
}

function validateQuestions(value: unknown, count: number): SuggestedQuestion[] {
  const questions = (value as { questions?: unknown } | null)?.questions
  if (!Array.isArray(questions) || questions.length !== count) throw new Error('문항 수가 일치하지 않습니다.')
  return questions.map(question => {
    if (!question || typeof question.title !== 'string' || !question.title.trim() ||
        question.title.trim().length > 200 || !Object.hasOwn(answerQuestionTypes, question.type) ||
        typeof question.required !== 'boolean' || !Array.isArray(question.options)) throw new Error('문항 형식이 올바르지 않습니다.')
    const type = question.type as SuggestedQuestion['type']
    const options: string[] = []
    if (hasChoices(type)) {
      if (question.options.length < 2 || question.options.length > 20) throw new Error('보기 개수를 확인해 주세요.')
      for (const option of question.options) {
        if (typeof option !== 'string' || !option.trim() || option.trim().length > 150) throw new Error('보기 형식이 올바르지 않습니다.')
        options.push(option.trim())
      }
      if (new Set(options).size !== options.length) throw new Error('보기가 중복되었습니다.')
    }
    return { title: question.title.trim(), type, required: question.required, options }
  })
}

const upstreamCodes = new Set([
  'invalid_api_key', 'insufficient_quota', 'rate_limit_exceeded', 'model_not_found',
  'unsupported_value', 'invalid_request_error', 'invalid_json_schema', 'billing_hard_limit_reached',
])

async function providerError(response: Response, provider: string) {
  const body = await response.json().catch(() => null)
  const rawCode = body?.error?.code
  const type = body?.error?.type
  const code = upstreamCodes.has(rawCode) ? rawCode : upstreamCodes.has(type) ? type : 'unclassified'
  const retryHeader = response.headers.get('retry-after')
  const retrySeconds = retryHeader && /^\d{1,6}$/.test(retryHeader) ? Number(retryHeader) : undefined
  const rateLimitReached = response.headers.get('x-ratelimit-remaining-requests') === '0' ||
    response.headers.get('x-ratelimit-remaining-tokens') === '0'
  console.warn('[survey-gpt] Provider request rejected', {
    provider, status: response.status, code, retrySeconds, rateLimitReached,
  })
  if (response.status === 401 || code === 'invalid_api_key') return provider + ' API 키가 유효하지 않습니다. Vercel의 키 설정을 확인해 주세요.'
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return provider + ' API 사용 한도에 도달했습니다. 프로젝트의 결제 또는 한도를 확인해 주세요.'
  if (code === 'model_not_found' || response.status === 404) return '설문 생성 모델을 사용할 수 없습니다. 모델 설정과 접근 권한을 확인해 주세요.'
  if (response.status === 403) return provider + ' API 프로젝트에서 해당 요청을 허용하지 않습니다. 모델과 키 권한을 확인해 주세요.'
  if (response.status === 429) {
    if (retrySeconds && retrySeconds > 0) return `${provider} 요청이 제한됐습니다. ${retrySeconds}초 후 다시 시도해 주세요.`
    if (code === 'rate_limit_exceeded' || rateLimitReached) return provider + ' 요청 또는 토큰 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.'
    return provider + '가 요청을 제한했습니다(429). 세부 사유를 확인할 수 없어 API 프로젝트의 사용량과 한도를 확인해 주세요.'
  }
  return provider + '가 문항 생성 요청을 처리하지 못했습니다. Vercel 로그에서 [survey-gpt]를 확인해 주세요.'
}

const pending = new Set<string>()

export async function generateQuestions(owner: string, input: unknown, count: unknown, context?: unknown) {
  if (typeof input !== 'string' || input.length > maxPromptLength || !input.trim() ||
      typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > maxGeneratedQuestions) {
    throw new Error('문항 수와 질문 초안을 확인해 주세요.')
  }
  const selection = process.env.SURVEY_AI_PROVIDER?.trim().toLowerCase() || 'openai'
  if (selection !== 'openai' && selection !== 'groq') throw new Error('설문 AI 제공업체 설정을 확인해 주세요.')
  const useGroq = selection === 'groq'
  const provider = useGroq ? 'Groq' : 'OpenAI'
  const key = (useGroq ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY)?.trim()
  if (!key) throw new Error(useGroq ? 'GROQ_API_KEY 설정이 필요합니다.' : 'GPT 연결 설정이 필요합니다.')
  const endpoint = useGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions'
  const model = useGroq ? process.env.GROQ_SURVEY_MODEL?.trim() || 'openai/gpt-oss-20b' :
    process.env.OPENAI_SURVEY_MODEL?.trim() || 'gpt-4.1-mini'
  const system = useGroq
    ? instructions + ' JSON 객체만 반환하세요. 최상위 키는 questions, 각 문항에는 title, type, required, options가 있어야 합니다.'
    : instructions
  if (pending.has(owner)) throw new Error('이미 문항을 생성하고 있습니다.')
  const prompt = input.trim()
  const source = context && typeof context === 'object' ? context as Record<string, unknown> : {}
  const draftContext = {
    title: typeof source.title === 'string' ? source.title.slice(0, 120) : '',
    category: typeof source.category === 'string' ? source.category.slice(0, 50) : '',
    description: typeof source.description === 'string' ? source.description.slice(0, 1500) : '',
  }
  pending.add(owner)
  try {
    await reserveGeneration(owner)
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model,
          max_completion_tokens: 6000,
          messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify({ count, prompt, survey: draftContext }) }],
          ...(useGroq ? { response_format: { type: 'json_object' } } : {
            store: false,
            response_format: { type: 'json_schema', json_schema: { name: 'survey_questions', strict: true, schema } },
          }),
        }),
      })
    } catch (error) {
      const timeout = error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
      console.warn('[survey-gpt] Provider connection failed', { provider, reason: timeout ? 'timeout' : 'network' })
      throw new Error(timeout ? 'GPT 응답 시간이 초과됐습니다. 문항 수를 줄여 다시 시도해 주세요.' : provider + '에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    }
    if (!response.ok) throw new Error(await providerError(response, provider))

    let questions: SuggestedQuestion[]
    try {
      const result = await response.json()
      const choice = result.choices?.[0]
      if (choice?.finish_reason === 'length') throw new Error('truncated')
      if (choice?.message?.refusal) throw new Error('refused')
      questions = validateQuestions(JSON.parse(choice?.message?.content), count)
    } catch (error) {
      const reason = error instanceof Error && ['truncated', 'refused'].includes(error.message) ? error.message : 'invalid_output'
      console.warn('[survey-gpt] Provider output rejected', { provider, reason })
      throw new Error(reason === 'truncated' ? 'GPT 응답이 길어서 끝까지 생성되지 않았습니다. 문항 수를 줄여 주세요.' :
        reason === 'refused' ? 'GPT가 이 요청에 응답하지 않았습니다. 문항 초안을 바꿔 주세요.' :
        'GPT가 설문 문항 형식에 맞는 응답을 보내지 않았습니다. 다시 시도해 주세요.')
    }
    return await saveItem(owner, 'prompt', randomUUID(), { prompt, count, questions })
  } finally {
    pending.delete(owner)
  }
}
