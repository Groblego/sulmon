import 'server-only'
import { parseFormUrl, parseGoogleForm } from './form-import'

export async function importGoogleForm(value: unknown) {
  let url = parseFormUrl(value)
  const signal = AbortSignal.timeout(8000)
  const maxBytes = 3_000_000
  for (let redirects = 0; redirects <= 4; redirects++) {
    // Validate each redirect before following it and send no user credentials.
    const response = await fetch(url, { redirect: 'manual', cache: 'no-store', signal }).catch(() => {
      throw new Error('Google Forms에 연결할 수 없습니다. 서버의 외부 접속 설정을 확인해 주세요.')
    })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (!location) break
      url = parseFormUrl(new URL(location, url).href)
      continue
    }
    if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/html')) {
      await response.body?.cancel()
      break
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let html = ''
    let size = 0
    while (true) {
      const { value: chunk, done } = await reader.read()
      if (done) break
      size += chunk.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        throw new Error('폼이 너무 큽니다. 필요한 문항만 붙여넣어 주세요.')
      }
      html += decoder.decode(chunk, { stream: true })
    }
    return parseGoogleForm(html + decoder.decode())
  }
  throw new Error('폼을 열 수 없습니다. 로그인 없이 열리는 공개 응답 링크를 사용해 주세요.')
}
