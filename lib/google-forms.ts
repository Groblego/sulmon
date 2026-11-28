import 'server-only'
import { randomUUID } from 'node:crypto'
import type { Question } from './domain'
import { maxQuestions } from './survey-workspace'

export type ImportedForm = { title: string; description: string; questions: Question[] }

const invalidLink = '응답용 Google Forms 링크(docs.google.com 또는 forms.gle)를 입력해 주세요.'
const unavailable = 'Google Forms를 열 수 없습니다. 로그인 없이 응답할 수 있는 공개 링크인지 확인해 주세요.'
const shortLinkUnavailable = 'Google Forms 단축 링크를 열 수 없습니다. 브라우저에서 링크를 연 뒤 주소창의 docs.google.com 응답 주소를 붙여넣어 주세요.'
const types: Partial<Record<number, Question['type']>> = { 0: 'short', 1: 'long', 2: 'radio', 3: 'radio', 4: 'check', 5: 'radio', 6: 'info', 8: 'info' }
const maxBytes = 2_000_000
const maxRedirects = 5

class UnsupportedItem extends Error {}

function formUrl(value: string) {
  const url = new URL(/^(forms\.gle|docs\.google\.com)\//i.test(value) ? 'https://' + value : value)
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error(invalidLink)
  if (url.hostname === 'forms.gle' && /^\/[\w-]+\/?$/.test(url.pathname)) return new URL(url.pathname, url.origin)
  const path = url.pathname.match(/^\/forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/viewform\/?$/)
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
  const questions = items.map((item, index): Question => {
    try {
      const unsupported = (reason: string) => new UnsupportedItem(`Google Forms의 ${index + 1}번째 항목을 가져올 수 없습니다. ${reason}`)
      const title = typeof item?.[1] === 'string' ? item[1].trim() : ''
      let description = typeof item?.[2] === 'string' ? item[2].trim() : ''
      const type = types[item?.[3]]
      if (!title || title.length > 200) throw unsupported('제목은 1~200자로 입력해 주세요.')
      if (type === 'info') {
        if (item.slice(4, 11).some((setting: unknown) => setting != null)) throw unsupported('특수 설정이 있는 섹션 또는 안내문을 지원하지 않습니다.')
        if (description.length > 1000) throw unsupported('안내문 설명은 1,000자 이내여야 합니다.')
        return { id: randomUUID(), title, description, type, required: false, options: [] }
      }
      const entries = item?.[4]
      const entry = entries?.[0]
      if (!type || entries?.length !== 1 || ![0, 1].includes(entry?.[2])) {
        throw unsupported('지원하지 않는 문항 유형 또는 구조입니다.')
      }
      if (entry?.[4]?.length) throw unsupported('Google Forms에서 설정한 응답 유효성 규칙을 지원하지 않습니다.')
      const options: string[] = []
      let allowOther = false
      if (type === 'radio' || type === 'check') {
        if (!Array.isArray(entry[1]) || entry[1].length < 2 || entry[1].length > 20) throw unsupported('보기는 2~20개여야 합니다.')
        for (const option of entry[1]) {
          const label = typeof option?.[0] === 'string' ? option[0].trim() : ''
          if (option?.[2] != null || option?.[5]) throw unsupported('섹션 이동이나 이미지가 있는 보기를 지원하지 않습니다.')
          if (option?.[4] === 1 && !allowOther) {
            allowOther = true
            continue
          }
          if (!label || label.length > 150 || option[4] || options.includes(label)) throw unsupported('빈 보기, 중복 보기 또는 150자를 넘는 보기를 확인해 주세요.')
          options.push(label)
        }
      }
      if (item[3] === 5 && Array.isArray(entry[3])) {
        const [start, end] = entry[3]
        description = [description,
          typeof start === 'string' && start.trim() ? options[0] + ' — ' + start.trim() : '',
          typeof end === 'string' && end.trim() ? options.at(-1) + ' — ' + end.trim() : '',
        ].filter(Boolean).join('\n')
      }
      if (description.length > 1000) throw unsupported('문항 설명은 1,000자 이내여야 합니다.')
      return { id: randomUUID(), title, ...(description && { description }), type, required: entry[2] === 1, options, ...(allowOther && { allowOther }) }
    } catch (error) {
      if (!(error instanceof UnsupportedItem)) throw error
      const title = typeof item?.[1] === 'string' ? item[1].trim().slice(0, 200) : ''
      const description = typeof item?.[2] === 'string' ? item[2].trim().slice(0, 1000) : ''
      const sourceType = types[item?.[3]]
      const entries = Array.isArray(item?.[4]) ? item[4] : []
      const sourceOptions = Array.isArray(entries[0]?.[1]) ? entries[0][1] : []
      const options: string[] = [...new Set<string>(sourceOptions.flatMap((option: unknown[]) =>
        typeof option?.[0] === 'string' && option[0].trim() && option[0].trim().length <= 150 && !option[4] ? [option[0].trim()] : []
      ))].slice(0, 20)
      const keepChoices = (sourceType === 'radio' || sourceType === 'check') && options.length >= 2
      const type = keepChoices ? sourceType : [6, 8, 11, 12].includes(item?.[3]) ? 'info' : sourceType === 'short' ? 'short' : 'long'
      return {
        id: randomUUID(), title: title || `Google Forms 항목 ${index + 1}`, description,
        type, required: type !== 'info' && entries.some((entry: unknown[]) => entry?.[2] === 1),
        options: keepChoices ? options : [], importIssue: error.message,
      }
    }
  })
  if (!questions.some(q => q.type !== 'info' || q.importIssue)) throw new Error('응답 문항이 있는 Google Forms를 선택해 주세요.')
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
  const visited = new Set<string>()
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (visited.has(url.href)) throw new Error(unavailable)
    visited.add(url.href)
    let response: Response
    try { response = await fetch(url, { redirect: 'manual', cache: 'no-store', signal }) }
    catch { throw new Error(url.hostname === 'forms.gle' ? shortLinkUnavailable : unavailable) }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel().catch(() => {})
      const location = response.headers.get('location')
      try {
        if (!location) throw new Error(unavailable)
        url = formUrl(new URL(location, url).href)
      } catch { throw new Error(url.hostname === 'forms.gle' ? shortLinkUnavailable : unavailable) }
      continue
    }
    if (!response.ok && url.hostname === 'forms.gle') throw new Error(shortLinkUnavailable)
    const html = await readHtml(response).catch(() => { throw new Error(unavailable) })
    return parseForm(html)
  }
  throw new Error(unavailable)
}
