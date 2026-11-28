import 'server-only'
import { randomUUID } from 'node:crypto'
import type { Question } from './domain'
import { maxQuestions } from './survey-workspace'

export type ImportedForm = { title: string; description: string; questions: Question[] }

const invalidLink = '응답용 Google Forms 링크(docs.google.com 또는 forms.gle)를 입력해 주세요.'
const unavailable = 'Google Forms를 열 수 없습니다. 로그인 없이 응답할 수 있는 공개 링크인지 확인해 주세요.'
const unsupported = '이 Google Forms에는 가져올 수 없는 문항이나 설정이 있습니다. 문항을 직접 작성해 주세요.'
const types: Partial<Record<number, Question['type']>> = { 0: 'short', 1: 'long', 2: 'radio', 3: 'radio', 4: 'check' }
const maxBytes = 2_000_000

function formUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error(invalidLink)
  if (url.hostname === 'forms.gle' && /^\/[\w-]+\/?$/.test(url.pathname)) return new URL(url.pathname, url.origin)
  const path = url.pathname.match(/^\/forms\/d\/(?:e\/)?[\w-]+\/viewform\/?$/)
  if (url.hostname === 'docs.google.com' && path) return new URL(path[0].replace(/\/$/, ''), url.origin)
  throw new Error(invalidLink)
}

async function readHtml(response: Response) {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html') || !response.body) throw new Error(unavailable)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let html = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return html + decoder.decode()
      size += value.byteLength
      if (size > maxBytes) throw new Error('Google Forms 페이지가 너무 큽니다.')
      html += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function parseForm(html: string): ImportedForm {
  // Google embeds the responder form as JSON. Never execute the page's scripts.
  const data = html.match(/\bvar\s+FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/i)?.[1]
  if (!data) throw new Error(unavailable)
  let payload
  try { payload = JSON.parse(data) } catch { throw new Error(unavailable) }
  const form = payload?.[1]
  const items = form?.[1]
  if (!Array.isArray(items) || !items.length || items.length > maxQuestions) throw new Error('문항이 1~50개인 Google Forms를 가져올 수 있습니다.')
  const questions = items.map((item): Question => {
    const title = typeof item?.[1] === 'string' ? item[1].trim() : ''
    const description = typeof item?.[2] === 'string' ? item[2].trim() : ''
    const type = types[item?.[3]]
    const entries = item?.[4]
    const entry = entries?.[0]
    if (!type || !title || title.length > 200 || description.length > 1000 || entries?.length !== 1 ||
      ![0, 1].includes(entry?.[2]) || entry?.[4]?.length) throw new Error(unsupported)
    const options: string[] = []
    let allowOther = false
    if (type === 'radio' || type === 'check') {
      if (!Array.isArray(entry[1]) || entry[1].length < 2 || entry[1].length > 20) throw new Error(unsupported)
      for (const option of entry[1]) {
        const label = typeof option?.[0] === 'string' ? option[0].trim() : ''
        if (option?.[2] != null || option?.[5]) throw new Error(unsupported)
        if (option?.[4] === 1 && !allowOther) {
          allowOther = true
          continue
        }
        if (!label || label.length > 150 || option[4] || options.includes(label)) throw new Error(unsupported)
        options.push(label)
      }
    }
    return { id: randomUUID(), title, ...(description && { description }), type, required: entry[2] === 1, options, ...(allowOther && { allowOther }) }
  })
  const title = [form[8], payload[3]].find(value => typeof value === 'string' && value.trim())?.trim() ?? ''
  const description = typeof form[0] === 'string' ? form[0].trim() : ''
  if (!title || title.length > 120 || description.length > 1500) throw new Error('Google Forms의 제목이나 설명 길이를 확인해 주세요.')
  return { title, description, questions }
}

export async function importGoogleForm(value: unknown): Promise<ImportedForm> {
  let url: URL
  try {
    if (typeof value !== 'string' || value.length > 2048) throw new Error(invalidLink)
    url = formUrl(value.trim())
  } catch { throw new Error(invalidLink) }

  const signal = AbortSignal.timeout(8000)
  for (let hop = 0; hop < 3; hop++) {
    let response: Response
    try { response = await fetch(url, { redirect: 'manual', cache: 'no-store', signal }) }
    catch { throw new Error(unavailable) }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel().catch(() => {})
      const location = response.headers.get('location')
      try {
        if (!location) throw new Error(unavailable)
        url = formUrl(new URL(location, url).href)
      } catch { throw new Error(unavailable) }
      continue
    }
    const html = await readHtml(response).catch(() => { throw new Error(unavailable) })
    return parseForm(html)
  }
  throw new Error(unavailable)
}
