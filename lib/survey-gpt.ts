import 'server-only'
import { randomUUID } from 'node:crypto'
import { reserveGeneration, saveItem } from './survey-archive'
import { maxGeneratedQuestions, maxPromptLength, questionTypes, type SuggestedQuestion } from './survey-workspace'

const instructions = [
  '당신은 설문 문항 편집 도우미입니다. 사용자가 요청한 문항 수를 정확히 맞추세요.',
  '질문 초안에서 의도를 보존하고 중립적이고 자연스러운 문장으로 작성하세요. 별도 언어 요청이 없으면 한국어로 작성하세요.',
  'short는 단답, long은 서술, radio는 단일 선택, check는 복수 선택입니다.',
  '객관식과 복수 선택은 서로 다른 보기 2~8개를 제공합니다. 만족도는 순서가 있는 5점 척도를 권장합니다.',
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
          type: { type: 'string', enum: Object.keys(questionTypes) },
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
        question.title.trim().length > 200 || !Object.hasOwn(questionTypes, question.type) ||
        typeof question.required !== 'boolean' || !Array.isArray(question.options)) throw new Error('문항 형식이 올바르지 않습니다.')
    const type = question.type as SuggestedQuestion['type']
    const options: string[] = []
    if (type === 'radio' || type === 'check') {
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

const pending = new Set<string>()

export async function generateQuestions(owner: string, input: unknown, count: unknown, context?: unknown) {
  if (typeof input !== 'string' || input.length > maxPromptLength || !input.trim() ||
      typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > maxGeneratedQuestions) {
    throw new Error('문항 수와 질문 초안을 확인해 주세요.')
  }
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error('GPT 연결 설정이 필요합니다.')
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
    let questions: SuggestedQuestion[]
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: process.env.OPENAI_SURVEY_MODEL || 'gpt-4.1-mini',
          store: false,
          max_completion_tokens: 6000,
          messages: [{ role: 'system', content: instructions }, { role: 'user', content: JSON.stringify({ count, prompt, survey: draftContext }) }],
          response_format: { type: 'json_schema', json_schema: { name: 'survey_questions', strict: true, schema } },
        }),
      })
      if (!response.ok) throw new Error('OpenAI request failed')
      const result = await response.json()
      questions = validateQuestions(JSON.parse(result.choices[0].message.content), count)
    } catch {
      throw new Error('GPT 문항을 생성할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    }
    return await saveItem(owner, 'prompt', randomUUID(), { prompt, count, questions })
  } finally {
    pending.delete(owner)
  }
}
