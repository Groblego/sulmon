'use client'

import { useState } from 'react'
import type { Answers, Question } from '@/lib/domain'

const number = new Intl.NumberFormat('ko-KR')
const percent = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 1 })
const pageSize = 5

function TextResponses({ responses }: { responses: string[] }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.ceil(responses.length / pageSize)
  const current = Math.min(page, pageCount - 1)
  const start = current * pageSize

  return <>
    <ol className="text-responses" start={start + 1}>
      {responses.slice(start, start + pageSize).map((response, i) => <li key={start + i}>{response}</li>)}
    </ol>
    {pageCount > 1 && <div className="response-pages">
      <button type="button" className="button outline" onClick={() => setPage(current - 1)} disabled={current === 0}>이전 답변</button>
      <span aria-live="polite">{current + 1} / {pageCount} 페이지</span>
      <button type="button" className="button outline" onClick={() => setPage(current + 1)} disabled={current === pageCount - 1}>다음 답변</button>
    </div>}
  </>
}

function QuestionResult({ question, index, responses }: {
  question: Question; index: number; responses: Answers[]
}) {
  const multiple = question.type === 'check'
  const isChoice = multiple || question.type === 'radio'
  const options = new Map(question.options.map(option => [option, 0]))
  const text: string[] = []
  let answered = 0

  for (const response of responses) {
    const value = response[question.id]
    if (!isChoice) {
      if (typeof value === 'string' && value.trim()) text.push(value)
      continue
    }
    const selected = Array.isArray(value) ? new Set(value) : new Set(value ? [value] : [])
    const valid = [...selected].filter(option => options.has(option))
    if (!valid.length) continue
    answered += 1
    for (const option of valid) options.set(option, (options.get(option) ?? 0) + 1)
  }
  if (!isChoice) answered = text.length

  return <article className="response-question">
    <h3>{index + 1}. {question.title}</h3>
    <p className="response-count">응답 {number.format(answered)}건 · 미응답 {number.format(responses.length - answered)}건</p>
    {!answered ? <p className="response-count">아직 이 문항에 대한 답변이 없습니다.</p> : isChoice ? <>
      {multiple && <p className="response-count">복수 선택 문항입니다. 비율은 이 문항에 답한 사람을 기준으로 계산합니다.</p>}
      <ul className="choice-results">
        {[...options].map(([option, count]) => {
          const ratio = count / answered
          return <li key={option}>
            <div><span>{option}</span><strong>{number.format(count)}명 ({percent.format(ratio)})</strong></div>
            <div className="response-bar" aria-hidden="true"><span style={{ width: ratio * 100 + '%' }}/></div>
          </li>
        })}
      </ul>
    </> : <TextResponses responses={text}/>}
  </article>
}

export default function ResponseSummary({ questions, responses }: { questions: Question[]; responses: Answers[] }) {
  return <details className="response-summary">
    <summary>응답 요약 <span>총 {number.format(responses.length)}건</span></summary>
    {responses.length ? <div className="response-questions">
      {questions.map((question, index) => <QuestionResult key={question.id} question={question} index={index} responses={responses}/>)}
    </div> : <p className="response-count">응답이 제출되면 문항별 결과를 볼 수 있습니다.</p>}
  </details>
}
