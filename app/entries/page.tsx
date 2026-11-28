import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, Gift, Ticket } from 'lucide-react'
import { currentUser } from '@/lib/auth'
import { readState, type Entry, type Stored } from '@/lib/db'
import { isClosed, prizes } from '@/lib/domain'

export const metadata: Metadata = { title: '내 응모함' }

const date = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric',
})

function entryStatus(survey: Stored, entry: Entry) {
  if (survey.draw?.winners.includes(entry.id)) return { label: '당첨', tone: 'won' }
  if (survey.draw) return entry.status === '승인' ? { label: '미당첨', tone: 'neutral' } : { label: '미승인 종료', tone: 'neutral' }
  if (entry.status !== '승인') return { label: '승인 대기', tone: 'pending' }
  return { label: isClosed(survey) ? '추첨 대기' : '추첨 예정', tone: 'pending' }
}

export default async function EntriesPage() {
  const user = await currentUser()
  if (!user) redirect('/login?next=/entries')
  const { surveys } = await readState()
  const entries = surveys.flatMap(survey => survey.entries
    .filter(entry => entry.user === user.id)
    .map(entry => ({ survey, entry })))
    .sort((a, b) => Date.parse(b.entry.created) - Date.parse(a.entry.created))

  return <main className="wrap inner">
    <header className="page-heading results-heading">
      <div><h1>내 응모함</h1><p>내가 응모한 설문의 승인 상태와 추첨 결과를 확인하세요.</p></div>
      <Link className="button outline" href="/prizes"><Gift size={16}/>내 경품함</Link>
    </header>
    {entries.length === 0 ? <section className="panel entry-empty">
      <Ticket size={24} aria-hidden="true"/>
      <h2>아직 응모한 설문이 없어요</h2>
      <Link className="button primary" href="/">설문 둘러보기<ArrowRight size={16}/></Link>
    </section> : <ul className="entry-history" aria-label="내 응모 내역">
      {entries.map(({ survey, entry }) => {
        const status = entryStatus(survey, entry)
        return <li className="panel entry-history-card" key={entry.id}>
          <div className="entry-history-heading">
            <h2>{survey.title}</h2>
            <span className="entry-status" data-tone={status.tone}>{status.label}</span>
          </div>
          <dl className="entry-history-meta">
            <div><dt>경품</dt><dd>{prizes[survey.prize].name}</dd></div>
            <div><dt>응모일</dt><dd><time dateTime={entry.created}>{date.format(new Date(entry.created))}</time></dd></div>
            <div><dt>{survey.draw ? '추첨일' : '모집 마감일'}</dt><dd><time dateTime={survey.draw?.created ?? survey.deadline}>{date.format(new Date(survey.draw?.created ?? survey.deadline))}</time></dd></div>
          </dl>
          {survey.unpublishedAt ? <span>공개가 종료된 설문입니다.</span> : <Link className="button outline" href={'/surveys/' + survey.id} aria-label={survey.title + ' 설문 보기'}>설문 보기<ArrowRight size={16}/></Link>}
        </li>
      })}
    </ul>}
  </main>
}
