import { currentUser } from '@/lib/auth'
import { readState } from '@/lib/db'

function cell(value: string) {
  const safe = /^[\s\u200b]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
export async function GET(_request: Request, { params }: { params: Promise<{id: string}> }) {
  const user = await currentUser()
  if (!user) return new Response('로그인이 필요합니다.', { status: 401 })
  const { id } = await params
  const s = (await readState()).surveys.find(s => s.id === id && s.owner === user.id && s.mode === 'internal')
  if (!s) return new Response('설문을 찾을 수 없습니다.', { status: 404 })
  const questions = s.questions.filter(q => q.type !== 'info')
  const rows = [['이메일', '제출 일시', ...questions.map(q => q.title)], ...s.entries.map(e => [e.email, e.created, ...questions.map(q => {
    const value = e.answers[q.id]
    if (value && typeof value === 'object' && !Array.isArray(value)) return [...value.choices, '기타: ' + value.other].join(' / ')
    return Array.isArray(value) ? value.join(' / ') : value || ''
  })])]
  return new Response('\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n'), { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="survey-' + s.id + '.csv"', 'Cache-Control': 'private, no-store'
  } })
}
