import { ArrowRight, ArrowUpRight, CalendarDays, Clock3, Coffee, Gift, ShoppingBag, Ticket } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { dateLabel, isClosed, prizes, type Prize, type Survey } from '@/lib/domain'
import Share from './share'

export function PrizeIcon({ prize }: { prize: Prize }) {
  const Icon = { coffee: Coffee, store: ShoppingBag, delivery: Ticket }[prize]
  return <span className={'prize-icon ' + prize}><Icon size={26} strokeWidth={1.8}/></span>
}
export function PrizePhoto({ prize }: { prize: Prize }) {
  return <Image className="prize-photo" src={'/prizes/' + prize + '.webp'} alt="" unoptimized width={94} height={76}/>
}
export default function SurveyCard({ survey, variant = 'list', action }: { survey: Survey; variant?: 'list' | 'detail' | 'preview'; action?: React.ReactNode }) {
  const closed = isClosed(survey)
  const path = '/surveys/' + survey.id
  const category = ['대학생','IT·테크','소비·생활','문화·취미','기타'].indexOf(survey.category)
  const Title = variant === 'detail' ? 'h1' : 'h3'
  return <article className={'survey-card ' + variant}>
    <div className="survey-body">
      <div className="card-top"><div className="badges"><span className={'category cat-' + category}>{survey.category}</span><span className={'status ' + (closed ? 'closed' : '')}><i/>{closed ? '모집 마감' : '모집 중'}</span></div>{variant !== 'preview' && <Share id={survey.id} title={survey.title} compact/>}</div>
      <Title>{variant === 'list' ? <Link href={path}>{survey.title}</Link> : survey.title}</Title>
      <p>{survey.description}</p>
      <div className="card-bottom">
        <div className="meta"><span><Clock3 size={14}/>약 {survey.minutes}분</span><span><CalendarDays size={14}/>{dateLabel(survey.deadline)} 마감</span></div>
      </div>
    </div>
    <div className="prize-area">
      <div className="prize-info"><PrizePhoto prize={survey.prize}/><div><div className="prize-label"><Gift size={13}/>참여 경품</div><strong>{prizes[survey.prize].name}</strong><small>추첨 <b>{survey.winners}명</b></small></div></div>
      {action || (variant === 'preview' || closed ? <button type="button" className="button primary participate" disabled>{closed ? '모집 마감' : '참여하기'}</button> :
        <Link className="button primary participate" href={path}>참여하기 {survey.mode === 'external' ? <ArrowUpRight size={16}/> : <ArrowRight size={16}/>}</Link>)}
    </div>
  </article>
}
