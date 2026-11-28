'use client'
import type { Answers, Question } from '@/lib/domain'

export default function QuestionForm({ questions, answers, onChange }: { questions: Question[]; answers: Answers; onChange: (answers: Answers) => void }) {
  return <div className="field-stack">{questions.map((q, i) => {
    const selected = answers[q.id]
    const change = (value: string | string[]) => onChange({ ...answers, [q.id]: value })
    const heading = <>{i + 1}. {q.title || '제목 없는 문항'} {q.required && <span className="required" aria-label="필수">*</span>}</>
    if (q.type === 'short' || q.type === 'long') {
      return <label key={q.id} className="field question"><span>{heading}</span>{q.description && <small>{q.description}</small>}{q.type === 'short'
        ? <input required={q.required} value={typeof selected === 'string' ? selected : ''} maxLength={500} onChange={e => change(e.target.value)} placeholder="응답을 입력하세요"/>
        : <textarea required={q.required} value={typeof selected === 'string' ? selected : ''} maxLength={5000} onChange={e => change(e.target.value)} placeholder="응답을 입력하세요"/>}</label>
    }
    return <fieldset className="question" key={q.id}><legend>{heading}</legend>{q.description && <p>{q.description}</p>}
      {q.options.map((option, index) => <label className="choice" key={index}>
        <input type={q.type === 'radio' ? 'radio' : 'checkbox'} name={q.id} value={option}
          required={q.type === 'radio' && q.required} checked={q.type === 'radio' ? selected === option : Array.isArray(selected) && selected.includes(option)}
          onChange={e => {
            if (q.type === 'radio') change(option)
            else {
              const choices = Array.isArray(selected) ? selected : []
              change(e.target.checked ? [...choices, option] : choices.filter(o => o !== option))
            }
          }}/>{option || '보기 ' + (index + 1)}</label>)}
      {q.type === 'radio' && !q.required && selected && <button className="quiet" type="button" onClick={() => change('')}>선택 지우기</button>}
    </fieldset>
  })}</div>
}
