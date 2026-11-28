'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BarChart3, ChevronDown, Download, EyeOff } from 'lucide-react'
import type { Stored } from '@/lib/db'
import { dateLabel, isClosed, won } from '@/lib/domain'
import { send } from '@/lib/client'

export default function Manage({ surveys }: { surveys: Stored[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  async function act(action: string, id: string, entryId?: string) {
    setBusy(id)
    setError('')
    try { await send({ action, id, entryId }); router.refresh() }
    catch (e) { setError((e as Error).message) }
    finally { setBusy('') }
  }
  return <div className="field-stack">
    {error && <p className="notice error" role="alert">{error}</p>}
    {!surveys.length && <section className="panel"><h2>등록한 설문이 없어요</h2><Link className="button primary" href="/register">설문 등록</Link></section>}
    {surveys.map(s => <details className="panel management" key={s.id}>
      <summary><div><strong>{s.title}</strong><span>{s.unpublishedAt ? '공개 내려짐' : '게시됨 · ' + (isClosed(s) ? '모집 마감' : dateLabel(s.deadline) + '까지')} · 응모 {s.entries.length}명</span></div><ChevronDown size={19}/></summary>
      <div className="field-stack">
        <p>{s.order.status} · {won(s.order.total)}</p>
        <div className="actions">
          {!s.unpublishedAt && <Link className="button outline" href={'/surveys/' + s.id}>공개 설문 보기</Link>}
          {s.mode === 'internal' && <>
            <Link className="button outline" href={'/mine/' + s.id + '/results'}><BarChart3 size={16}/>결과 보기</Link>
            <a className="button outline" href={'/mine/' + s.id + '/csv'}><Download size={16}/>응답 CSV</a>
          </>}
          {!s.unpublishedAt && <button type="button" className="button outline" disabled={busy === s.id} onClick={() => {
            if (window.confirm('이 설문을 공개 목록에서 내릴까요? 새 응모는 중단되고 기존 응답과 추첨 기록은 보존됩니다.')) void act('unpublish', s.id)
          }}><EyeOff size={16}/>설문 내리기</button>}
          {!s.draw && <button className="button primary" disabled={!isClosed(s) || busy === s.id} onClick={() => act('draw', s.id)}>당첨자 추첨</button>}
        </div>
        {s.draw && <p className="notice">당첨 {s.draw.winners.length}명 / 설정 {s.winners}명 · {s.draw.delivery}</p>}
        <h2>응모자 목록</h2>
        {!s.entries.length && <p>아직 응모자가 없습니다.</p>}
        {s.entries.map(e => <div className="entry" key={e.id}><div><strong>{e.email}</strong><span>{e.status}{s.draw?.winners.includes(e.id) ? ' · 당첨' : ''}</span></div>
          {e.status === '본인 신고 완료' && !s.draw && <button className="button outline" disabled={busy === s.id} onClick={() => act('approve', s.id, e.id)}>승인</button>}</div>)}
      </div>
    </details>)}
  </div>
}
