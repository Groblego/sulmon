import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Download } from 'lucide-react'
import { currentUser } from '@/lib/auth'
import { readState } from '@/lib/db'
import { hasChoices, isClosed, isSingleChoice } from '@/lib/domain'
import { questionTypes } from '@/lib/survey-workspace'

export default async function SurveyResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await currentUser()
  if (!user) redirect('/login?next=' + encodeURIComponent('/mine/' + id + '/results'))
  const survey = (await readState()).surveys.find(s => s.id === id && s.owner === user.id && s.mode === 'internal')
  if (!survey) notFound()

  const questions = survey.questions.filter(q => q.type !== 'info')
  const total = survey.entries.length
  const number = new Intl.NumberFormat('ko-KR')
  const percent = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 1 })
  return <main className="wrap inner survey-results">
    <Link className="back" href="/mine"><ArrowLeft size={16}/>내 설문</Link>
    <header className="page-heading results-heading">
      <div><h1>설문 결과</h1><p>{survey.title}</p></div>
      <a className="button outline" href={'/mine/' + id + '/csv'}><Download size={16}/>응답 CSV</a>
    </header>
    <dl className="results-overview">
      <div className="panel"><dt>총 응답</dt><dd>{number.format(total)}명</dd></div>
      <div className="panel"><dt>설문 문항</dt><dd>{number.format(questions.length)}개</dd></div>
      <div className="panel"><dt>모집 상태</dt><dd>{survey.unpublishedAt ? '공개 내려짐' : isClosed(survey) ? '모집 마감' : '모집 중'}</dd></div>
    </dl>
    {total === 0 && <p className="notice">아직 제출된 응답이 없습니다.</p>}
    <div className="results-questions">
      {questions.map((q, index) => {
        const choiceQuestion = hasChoices(q.type)
        const counts = new Map(q.options.map(option => [option, 0]))
        const written: { id: string; text: string }[] = []
        let answered = 0
        for (const entry of survey.entries) {
          const value = Object.hasOwn(entry.answers, q.id) ? entry.answers[q.id] : undefined
          if (choiceQuestion) {
            const other = value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
            const selections = other?.choices ?? ( q.type === 'check' && Array.isArray(value) ? value :
              isSingleChoice(q.type) && typeof value === 'string' ? [value] : [])
            const valid = [...new Set(selections)].filter(option => counts.has(option))
            if (other) written.push({ id: entry.id, text: other.other })
            if (valid.length || other) answered++
            for (const option of valid) counts.set(option, counts.get(option)! + 1)
          } else if (typeof value === 'string' && value.trim()) {
            answered++
            written.push({ id: entry.id, text: value })
          }
        }
        return <section className="panel results-question" key={q.id} aria-labelledby={'result-question-' + index}>
          <div className="results-question-type">{questionTypes[q.type]}</div>
          <h2 id={'result-question-' + index}>{index + 1}. {q.title}</h2>
          <p>응답 {number.format(answered)}명 · 미응답 {number.format(total - answered)}명</p>
          {choiceQuestion ? <>
            <p className="results-note">{q.type === 'check' ? '문항 응답자 기준 · 복수 선택으로 합계가 100%를 넘을 수 있어요.' : '이 문항에 응답한 사람을 기준으로 계산했어요.'}</p>
            <ul className="results-bars">
              {[...counts].map(([option, count]) => {
                const share = answered ? count / answered : 0
                return <li key={option}>
                  <div><span>{option}</span><strong>{number.format(count)}명 · {percent.format(share)}</strong></div>
                  <div className="results-bar" aria-hidden="true"><span style={{ width: 100 * share + '%' }}/></div>
                </li>
              })}
              {q.allowOther && <li><div><span>기타 (직접 입력)</span><strong>{number.format(written.length)}명 · {percent.format(answered ? written.length / answered : 0)}</strong></div></li>}
            </ul>
            {written.length > 0 && <details className="results-written">
              <summary>기타 응답 {number.format(written.length)}개 보기</summary>
              <ul>{written.map(answer => <li key={answer.id}>{answer.text}</li>)}</ul>
            </details>}
          </> : written.length ? <details className="results-written">
            <summary>주관식 응답 {number.format(written.length)}개 보기</summary>
            <ul>{written.map(answer => <li key={answer.id}>{answer.text}</li>)}</ul>
          </details> : <p className="results-note">아직 작성된 응답이 없습니다.</p>}
        </section>
      })}
    </div>
  </main>
}
