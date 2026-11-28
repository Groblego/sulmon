import { maxQuestions, type SuggestedQuestion } from './survey-workspace'

export type ImportedForm = {
  title: string
  description: string
  questions: SuggestedQuestion[]
  skipped: number
}

export function parseFormUrl(value: unknown): URL {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) {
    throw new Error('지원되는 HTTPS 설문 주소를 입력해 주세요.')
  }
  const url = new URL(value)
  const isShort = url.hostname === 'forms.gle' && /^\/[\w-]+\/?$/.test(url.pathname)
  const isGoogle = url.hostname === 'docs.google.com' && /^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/(?:viewform|edit)\/?$/.test(url.pathname)
  if (url.protocol !== 'https:' || url.username || url.password || url.port || (!isShort && !isGoogle)) {
    throw new Error('Google Forms 공유 주소를 입력해 주세요. 네이버폼은 문항 붙여넣기를 이용해 주세요.')
  }
  url.search = ''
  url.hash = ''
  url.pathname = url.pathname.replace(/\/$/, '').replace(/\/edit$/, '/viewform')
  return url
}

function text(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

export function parseGoogleForm(html: string): ImportedForm {
  const source = html.match(/\bFB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\])\s*;\s*<\/script\s*>/i)?.[1]
  if (!source) throw new Error('공개 응답용 폼의 문항을 읽지 못했습니다. 공개 상태를 확인하거나 문항을 붙여넣어 주세요.')
  const data = JSON.parse(source)
  const form = data?.[1]
  if (!Array.isArray(form?.[1])) throw new Error('이 Google Forms의 문항 형식을 읽지 못했습니다.')
  const questions: SuggestedQuestion[] = []
  let skipped = 0

  for (const item of form[1]) {
    const code = item?.[3]
    const type = Number.isInteger(code) ? (['short', 'long', 'radio', 'radio', 'check'] as const)[code] : undefined
    const title = text(item?.[1], 200)
    const entry = item?.[4]?.[0]
    const choice = type === 'radio' || type === 'check'
    const raw = choice && Array.isArray(entry?.[1]) ? entry[1] : []
    const options = raw.map((option: unknown[]) => text(option?.[0], 150))
    if (!type || !title || !Array.isArray(entry) || questions.length >= maxQuestions ||
        (choice && (options.length < 2 || options.length > 20 || options.some((option: string) => !option) || new Set(options).size !== options.length))) {
      skipped++
      continue
    }
    questions.push({ title, type, required: entry[2] === 1, options })
  }
  if (!questions.length) throw new Error('가져올 수 있는 문항이 없습니다. 문항 붙여넣기를 이용해 주세요.')
  return { title: text(form[8], 120) || text(data[3], 120), description: text(form[0], 1500), questions, skipped }
}

export function parsePastedQuestions(value: string): SuggestedQuestion[] {
  const blocks = value.trim().split(/\r?\n\s*\r?\n/).filter(Boolean)
  if (!blocks.length || blocks.length > maxQuestions) throw new Error('문항을 1개 이상 50개 이하로 입력해 주세요.')
  return blocks.map((block, index) => {
    const [heading, ...lines] = block.split(/\r?\n/).map(line => line.trim())
    const marker = heading.match(/^\[(단답형|장문형|객관식|체크박스)( 필수)?\]\s*/)
    const types = { 단답형: 'short', 장문형: 'long', 객관식: 'radio', 체크박스: 'check' } as const
    const type = marker ? types[marker[1] as keyof typeof types] : lines.length ? 'radio' : 'short'
    const title = marker ? heading.slice(marker[0].length) : heading
    const options = lines.map(line => line.replace(/^[-•]\s+/, ''))
    const choice = type === 'radio' || type === 'check'
    if (!title || title.length > 200 ||
      (choice ? options.length < 2 || options.length > 20 || options.some(option => !option || option.length > 150) || new Set(options).size !== options.length : options.length > 0)) {
      throw new Error(`${index + 1}번째 문항의 질문과 보기를 확인해 주세요.`)
    }
    return { title, type, required: Boolean(marker?.[2]), options }
  })
}
