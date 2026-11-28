export const attachmentTypes = {
  'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image',
  'video/mp4': 'video', 'video/webm': 'video',
  'application/pdf': 'file', 'text/plain': 'file',
} as const
export const maxAttachmentBytes = 3 * 1024 * 1024
export const maxAttachments = 3
export type Attachment = { id: string; name: string; kind: 'image' | 'video' | 'file' }

export function attachmentIds(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > maxAttachments) throw new Error('첨부 자료를 최대 3개 선택하세요.')
  const ids = value.map(item => {
    if (!item || typeof item.id !== 'string' || !/^[a-f0-9-]{36}$/.test(item.id)) throw new Error('첨부 자료를 확인해 주세요.')
    return item.id as string
  })
  if (new Set(ids).size !== ids.length) throw new Error('중복 첨부 자료를 제거해 주세요.')
  return ids
}
