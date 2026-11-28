import { randomUUID } from 'node:crypto'
import { currentUser } from '@/lib/auth'
import { updateState } from '@/lib/db'
import { attachmentTypes, maxAttachmentBytes } from '@/lib/attachment-types'

export async function POST(request: Request) {
  if (request.headers.get('x-sulmoon-upload') !== '1') return Response.json({ error: '요청 출처를 확인해 주세요.' }, { status: 403 })
  const user = await currentUser()
  if (!user) return Response.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (Number(request.headers.get('content-length')) > maxAttachmentBytes + 65536) {
    return Response.json({ error: '파일당 최대 3MB까지 올릴 수 있습니다.' }, { status: 413 })
  }
  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || !file.size || !Object.hasOwn(attachmentTypes, file.type)) {
    return Response.json({ error: 'JPG, PNG, WebP, MP4, WebM, PDF, TXT 파일을 선택하세요.' }, { status: 400 })
  }
  if (file.size > maxAttachmentBytes) return Response.json({ error: '파일당 최대 3MB까지 올릴 수 있습니다.' }, { status: 413 })
  const id = randomUUID()
  const kind = attachmentTypes[file.type as keyof typeof attachmentTypes]
  const name = file.name.slice(0, 160)
  const data = Buffer.from(await file.arrayBuffer()).toString('base64')
  try {
    const stored = await updateState(async (_state, query) => {
      await query("DELETE FROM sulmon_private.survey_attachments WHERE owner = $1 AND survey_id IS NULL AND created < now() - interval '7 days'", [user.id])
      const { rows } = await query(
        `INSERT INTO sulmon_private.survey_attachments (id, owner, name, kind, mime, content)
         SELECT $1, $2, $3, $4, $5, decode($6, 'base64')
         WHERE (SELECT count(*) FROM sulmon_private.survey_attachments WHERE owner = $2 AND survey_id IS NULL) < 20
         RETURNING id`, [id, user.id, name, kind, file.type, data])
      return rows.length > 0
    })
    if (!stored) return Response.json({ error: '미게시 첨부 자료 한도에 도달했습니다. 사용하지 않는 첨부 자료를 삭제하세요.' }, { status: 409 })
    return Response.json({ id, name, kind })
  } catch {
    return Response.json({ error: '자료를 올리지 못했습니다. 다시 시도해 주세요.' }, { status: 503 })
  }
}
