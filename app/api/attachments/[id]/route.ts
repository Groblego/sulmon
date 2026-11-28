import { currentUser } from '@/lib/auth'
import { archiveQuery } from '@/lib/db'
import { readOnlyPreview } from '@/lib/runtime'

type Props = { params: Promise<{ id: string }> }
export async function GET(_request: Request, { params }: Props) {
  const { id } = await params
  if (readOnlyPreview() || !/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 })
  const user = await currentUser()
  const { rows: [row] } = await archiveQuery(
    "SELECT name, kind, mime, encode(content, 'base64') AS data FROM sulmon_private.survey_attachments WHERE id = $1 AND (survey_id IS NOT NULL OR owner = $2)",
    [id, user?.id ?? null])
  if (!row) return new Response(null, { status: 404 })
  const filename = encodeURIComponent(String(row.name).toWellFormed()).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16))
  return new Response(Buffer.from(String(row.data), 'base64'), { headers: {
    'Content-Type': String(row.mime),
    'Content-Disposition': (row.kind === 'file' ? 'attachment' : 'inline') + "; filename*=UTF-8''" + filename,
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  } })
}

export async function DELETE(request: Request, { params }: Props) {
  if (request.headers.get('x-sulmoon-upload') !== '1') return new Response(null, { status: 403 })
  const user = await currentUser()
  if (!user) return new Response(null, { status: 401 })
  const { id } = await params
  await archiveQuery('DELETE FROM sulmon_private.survey_attachments WHERE id = $1 AND owner = $2 AND survey_id IS NULL', [id, user.id])
  return new Response(null, { status: 204 })
}
