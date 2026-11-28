'use client'
import type { Answer, Answers, Question } from '@/lib/domain'

export default function QuestionForm({ questions, answers, onChange }: { questions: Question[]; answers: Answers; onChange: (answers: Answers) => void }) {
  let number = 0
  return <div className="field-stack">{questions.map(q => {
    if (q.type === 'info') return <section className="question field-stack" key={q.id}>
      <h3>{q.title}</h3>
      {q.description && <p className="whitespace-pre-line">{q.description}</p>}
    </section>
    number++
    const selected = answers[q.id]
    const other = selected && typeof selected === 'object' && !Array.isArray(selected) ? selected : undefined
    const choices = other?.choices ?? (Array.isArray(selected) ? selected : [])
    const change = (value: Answer) => onChange({ ...answers, [q.id]: value })
    const heading = <>{number}. {q.title || '제목 없는 문항'} {q.required && <span className="required" aria-label="필수">*</span>}</>
    if (q.type === 'short' || q.type === 'long') {
      return <label key={q.id} className="field question"><span>{heading}</span>{q.description && <small className="whitespace-pre-line">{q.description}</small>}{q.type === 'short'
        ? <input required={q.required} value={typeof selected === 'string' ? selected : ''} maxLength={500} onChange={e => change(e.target.value)} placeholder="응답을 입력하세요"/>
        : <textarea required={q.required} value={typeof selected === 'string' ? selected : ''} maxLength={5000} onChange={e => change(e.target.value)} placeholder="응답을 입력하세요"/>}</label>
    }
    if (q.type === 'dropdown') return <label key={q.id} className="field question">
      <span>{heading}</span>
      {q.description && <small className="whitespace-pre-line">{q.description}</small>}
      <select name={q.id} required={q.required} value={typeof selected === 'string' ? selected : ''} onChange={e => change(e.target.value)}>
        <option value="">선택해 주세요</option>
        {q.options.filter(option => option.trim()).map((option, index) => <option key={index} value={option}>{option}</option>)}
      </select>
    </label>
    return <fieldset className="question" key={q.id}><legend>{heading}</legend>{q.description && <p className="whitespace-pre-line">{q.description}</p>}
      {q.options.map((option, index) => <label className="choice" key={index}>
        <input type={q.type === 'radio' ? 'radio' : 'checkbox'} name={q.id} value={option}
          required={q.type === 'radio' && q.required} checked={q.type === 'radio' ? selected === option : choices.includes(option)}
          onChange={e => {
            if (q.type === 'radio') change(option)
            else {
              const next = e.target.checked ? [...choices, option] : choices.filter(o => o !== option)
              change(other ? { ...other, choices: next } : next)
            }
          }}/>{option || '보기 ' + (index + 1)}</label>)}
      {q.allowOther && <>
        <label className="choice">
          <input type={q.type === 'radio' ? 'radio' : 'checkbox'} name={q.id} checked={!!other}
            required={q.type === 'radio' && q.required}
            onChange={e => change(e.target.checked ? { other: '', choices } : choices)}/>기타 (직접 입력)
        </label>
        {other && <label className="field">기타 응답<input required maxLength={500} value={other.other}
          onChange={e => change({ ...other, other: e.target.value })}/></label>}
      </>}
      {q.type === 'radio' && !q.required && selected && <button className="quiet" type="button" onClick={() => change('')}>선택 지우기</button>}
    </fieldset>
  })}</div>
}
