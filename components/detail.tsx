'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, CheckCircle2, ExternalLink } from 'lucide-react'
import SurveyCard from './card'
import Share from './share'
import QuestionForm from './question-form'
import { send } from '@/lib/client'
import Attachments from './attachments'
import { isClosed, type Answers, type Survey } from '@/lib/domain'

export default function Detail({ survey, user, entered, opening }: { survey: Survey; user: boolean; entered: string; opening: boolean }) {
  const [inApp, setInApp] = useState(false)
  const [show, setShow] = useState(opening && user)
  const [answers, setAnswers] = useState<Answers>({})
  const [error, setError] = useState('')
  const [status, setStatus] = useState(entered)
  const [busy, setBusy] = useState(false)
  useEffect(() => setInApp(/KAKAOTALK|Instagram/i.test(navigator.userAgent)), [])
  const closed = isClosed(survey)
  async function submit() {
    setBusy(true)
    setError('')
    try { setStatus((await send<{status: string}>({ action: 'enter', id: survey.id, answers })).status) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const action = closed || status ? <button className="button primary participate" disabled>{closed ? '모집 마감' : '응모 완료'}</button> :
    user ? <button className="button primary participate" onClick={() => { setShow(true); window.history.replaceState(null, '', '?participate=1'); requestAnimationFrame(() => document.getElementById('participation')?.scrollIntoView({block:'start', behavior:'smooth'})) }}>참여하기 {survey.mode === 'external' && <ArrowUpRight size={16}/>}</button> :
    <Link className="button primary participate" href={'/login?next=' + encodeURIComponent('/surveys/' + survey.id + '?participate=1')}>참여하기 {survey.mode === 'external' && <ArrowUpRight size={16}/>}</Link>
  return <>
    <SurveyCard survey={survey} variant="detail" action={action}/>
    {!!survey.attachments?.length && <section className="panel"><h2>참고 자료</h2><Attachments items={survey.attachments}/></section>}
    {inApp && <aside className="notice browser-help"><strong>인앱 브라우저에서 열렸어요.</strong><p>로그인이나 응답에 문제가 있다면 앱 메뉴의 ‘기본 브라우저에서 열기’를 선택하세요. 메뉴에 없다면 아래에서 링크를 복사한 후 Safari 또는 Chrome 주소창에 붙여넣으세요.</p><Share id={survey.id} title={survey.title}/></aside>}
    {status ? <section className="panel completion" aria-live="polite"><CheckCircle2/><h2>{status === '본인 신고 완료' ? '응답 완료를 알렸어요' : '추첨 응모가 완료됐어요'}</h2><p>{status === '본인 신고 완료' ? '등록자가 승인하면 추첨에 포함됩니다.' : '같은 계정으로는 한 번만 응모할 수 있습니다.'}</p><Link className="button outline" href="/entries">내 응모함 보기</Link></section> :
    show && !closed && <section className="panel" id="participation">
      {survey.mode === 'internal' ? <form className="field-stack" onSubmit={e => { e.preventDefault(); void submit() }}>
        <h2>설문 응답</h2><QuestionForm questions={survey.questions} answers={answers} onChange={setAnswers}/>
        <button className="button primary" disabled={busy}>응답 제출 및 응모</button>
      </form> : <>
        <h2>외부 설문 참여</h2><p>응답 후 이 화면으로 돌아와 완료를 알려 주세요. 등록자가 승인한 응모만 추첨에 포함됩니다.</p>
        <div className="actions"><a className="button primary" href={survey.url} target={inApp ? '_self' : '_blank'} rel={inApp ? 'noreferrer' : 'noopener noreferrer'}>원본 설문 열기<ExternalLink size={16}/></a>
        <button className="button outline" disabled={busy} onClick={submit}>응답 완료</button></div>
      </>}
      {error && <p role="alert" className="notice error">{error}</p>}
    </section>}
  </>
}
