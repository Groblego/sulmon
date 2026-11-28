import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readState } from '@/lib/db'
import { prizes } from '@/lib/domain'

const shorten = (s: string, max: number) => {
  const chars = Array.from(s)
  return chars.length > max ? chars.slice(0, max).join('') + '…' : s
}
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const s = (await readState()).surveys.find(survey => survey.id === id && !survey.unpublishedAt)
  if (!s) return new Response('Not found', { status: 404 })
  const font = await readFile(join(process.cwd(), 'public/fonts/sulmon-kr.ttf'))
  return new ImageResponse(
    <div style={{ display: 'flex', padding: 50, gap: 30, width: '100%', height: '100%', background: '#f6f5f9', fontFamily: 'Korean', color: '#211f36' }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 690, padding: 42, borderRadius: 38, background: 'white' }}>
        <span style={{ color: '#6f501e', fontSize: 34, marginBottom: 29 }}>sulMoon · {s.category}</span>
        <span style={{ fontSize: 54, lineHeight: 1.24, overflowWrap: 'break-word' }}>{shorten(s.title, 62)}</span>
        <span style={{ fontSize: 30, color: '#5f5d70', marginTop: 29 }}>약 {s.minutes}분 소요</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 380, padding: 32, borderRadius: 38, color: '#fff', background: '#16132c' }}>
        <span style={{ fontSize: 30, color: '#ffe2a0', marginBottom: 21 }}>참여 경품</span>
        <span style={{ fontSize: 45, lineHeight: 1.25 }}>{prizes[s.prize].name}</span>
        <span style={{ fontSize: 34, marginTop: 25 }}>추첨 {s.winners}명</span>
      </div>
    </div>, { width: 1200, height: 630, headers: { 'Cache-Control': 'no-store' }, fonts: [{ name: 'Korean', data: font, weight: 700 }] })
}
