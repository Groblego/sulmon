import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight, Gift } from 'lucide-react'
import { currentUser } from '@/lib/auth'
import { readState } from '@/lib/db'
import { prizes } from '@/lib/domain'

export const metadata: Metadata = { title: '내 경품함' }

const date = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric',
})

export default async function PrizesPage() {
  const user = await currentUser()
  if (!user) redirect('/login?next=/prizes')

  const { surveys } = await readState()
  const winnings = surveys.flatMap(({ id, title, prize, entries, draw, unpublishedAt }) => {
    if (!draw) return []
    const won = entries.some(entry => entry.user === user.id && draw.winners.includes(entry.id))
    return won ? [{ id, title, prize, drawnAt: draw.created, delivery: draw.delivery, unpublishedAt }] : []
  }).sort((a, b) => Date.parse(b.drawnAt) - Date.parse(a.drawnAt))

  return <main className="wrap inner">
    <Link className="back" href="/entries"><ArrowLeft size={16}/>내 응모함</Link>
    <header className="page-heading"><h1>내 경품함</h1><p>당첨된 경품과 발송 상태를 확인하세요.</p></header>
    {winnings.length === 0 ? <section className="panel entry-empty">
      <Gift size={24} aria-hidden="true"/>
      <h2>아직 당첨된 경품이 없어요</h2>
      <Link className="button primary" href="/">설문 둘러보기<ArrowRight size={16}/></Link>
    </section> : <ul className="entry-history" aria-label="내 당첨 경품">
      {winnings.map(item => <li key={item.id} className="panel entry-history-card">
        <div className="entry-history-heading">
          <h2>{prizes[item.prize].name}</h2>
          <span className="entry-status" data-tone="won">당첨</span>
        </div>
        <dl className="entry-history-meta">
          <div><dt>설문</dt><dd>{item.title}</dd></div>
          <div><dt>당첨일</dt><dd><time dateTime={item.drawnAt}>{date.format(new Date(item.drawnAt))}</time></dd></div>
          <div><dt>발송 상태</dt><dd>{item.delivery}</dd></div>
        </dl>
        {item.unpublishedAt ? <span>공개가 종료된 설문입니다.</span> : <Link className="button outline" href={'/surveys/' + item.id} aria-label={item.title + ' 설문 보기'}>설문 보기<ArrowRight size={16}/></Link>}
      </li>)}
    </ul>}
  </main>
}
