export async function send<T = Record<string, never>>(body: Record<string, unknown>): Promise<T> {
  const result = await fetch('/api/service', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  const data = await result.json()
  if (!result.ok) throw new Error(data.error || '요청에 실패했습니다.')
  return data
}
