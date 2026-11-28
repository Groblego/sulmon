'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ClipboardList, ExternalLink, Eye, Gift, Plus, Sparkles, Trash2 } from 'lucide-react'
import SurveyCard, { PrizeIcon } from './card'
import QuestionForm from './question-form'
import SurveyAssistant from './survey-assistant'
import { maxQuestions, questionTypes as types } from '@/lib/survey-workspace'
import { categories, prizes, won, type Answers, type Draft, type Prize, type Question, type Quote } from '@/lib/domain'
import { send } from '@/lib/client'
import { parsePastedQuestions, type ImportedForm } from '@/lib/form-import'

const steps = ['기본 정보', '설문 설정', '경품 선택', '확인 및 결제']
const initial: Draft = { id: '', title: '', category: '대학생', description: '', minutes: 5, deadline: '', mode: 'internal', url: '', questions: [], prize: 'coffee', winners: 10 }
const identifier = () => globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')

export default function Register({ storageKey, onClose }: { storageKey: string; onClose: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [importUrl, setImportUrl] = useState('')
  const [pastedQuestions, setPastedQuestions] = useState('')
  const [imported, setImported] = useState<ImportedForm>()
  const [importBusy, setImportBusy] = useState(false)
  const [importError, setImportError] = useState('')
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [price, setPrice] = useState<Quote>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const [answers, setAnswers] = useState<Answers>({})
  const router = useRouter()

  useEffect(() => {
    try {
      const previous = localStorage.getItem(storageKey)
      if (previous) { setDraft(JSON.parse(previous)); return }
    } catch { /* Continue with a new draft when storage is unavailable. */ }
    setDraft({ ...initial, id: identifier() })
  }, [storageKey])

  function persist(next: Draft) {
    setDraft(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* In-memory draft stays available. */ }
  }
  function patch(value: Partial<Draft>) {
    persist({ ...draft, ...value })
  }
  async function loadImportedForm(fromLink: boolean) {
    setImportError('')
    setImported(undefined)
    setImportBusy(true)
    try {
      const result = fromLink
        ? await send<ImportedForm>({ action: 'import-google-form', url: importUrl })
        : { title: '', description: '', skipped: 0, questions: parsePastedQuestions(pastedQuestions) }
      setImported(result)
    } catch (error) {
      setImportError((error as Error).message)
    } finally {
      setImportBusy(false)
    }
  }
  function applyImportedForm(form: ImportedForm) {
    if (draft.questions.length && !window.confirm('현재 문항을 가져온 문항으로 교체할까요?')) return
    patch({
      title: draft.title || form.title,
      description: draft.description || form.description,
      mode: 'internal',
      url: '',
      questions: form.questions.map(question => ({ ...question, id: identifier() }))
    })
    setPreview(false)
    setAnswers({})
    setImported(undefined)
  }
  function openDraft(next: Draft) {
    if (hasDraftToReplace(next) && !window.confirm('현재 작성 중인 내용 대신 선택한 설문을 열까요?')) return
    persist(next)
    setStep(0)
    setError('')
    setPrice(undefined)
    setPreview(false)
    setAnswers({})
  }
  function hasDraftToReplace(next: Draft) {
    return JSON.stringify(draft) !== JSON.stringify(next) &&
      JSON.stringify({ ...draft, id: '' }) !== JSON.stringify(initial)
  }
  function updateQuestion(index: number, value: Partial<Question>) {
    patch({ questions: draft.questions.map((q, i) => i === index ? { ...q, ...value } : q) })
  }
  function move(index: number, delta: number) {
    const reordered = [...draft.questions]
    const [target] = reordered.splice(index, 1)
    reordered.splice(index + delta, 0, target)
    patch({ questions: reordered })
  }
  async function next() {
    setError('')
    try {
      if (step === 0 && (!draft.title.trim() || !draft.description.trim() || !(Date.parse(draft.deadline) > Date.now()))) throw new Error('제목, 설명과 미래 마감 일시를 입력해 주세요.')
      if (step === 1 && draft.mode === 'external') {
        const valid = URL.canParse(draft.url) && new URL(draft.url)
        if (!valid || valid.protocol !== 'https:' || valid.username || valid.password) throw new Error('유효한 HTTPS 주소를 입력해 주세요.')
      }
      if (step === 1 && draft.mode === 'internal' && (!draft.questions.length || draft.questions.some(q =>
        !q.title.trim() || ((q.type === 'radio' || q.type === 'check') && (q.options.length < 2 || q.options.some(o => !o.trim()) || new Set(q.options).size !== q.options.length))
      ))) throw new Error('문항을 추가하고 질문과 서로 다른 보기 두 개 이상을 입력해 주세요.')
      if (step === 2) {
        setBusy(true)
        setPrice(await send<Quote>({ action: 'quote', prize: draft.prize, quantity: draft.winners }))
      }
      setStep(step + 1)
      document.querySelector('.register-dialog')?.scrollTo(0, 0)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  async function pay(outcome: string) {
    setBusy(true)
    setError('')
    try {
      const { id } = await send<{id: string}>({ action: 'publish', draft, outcome })
      try { localStorage.removeItem(storageKey) } catch {}
      router.push('/surveys/' + id)
      router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  return <div className="register-layout" data-assistant-open={assistantOpen}>
    <div className="register">
    <div className="register-tools">
      <button type="button" className="button outline" aria-expanded={assistantOpen} aria-controls="survey-assistant" onClick={() => setAssistantOpen(!assistantOpen)}><Sparkles size={16}/>GPT 설문 도우미</button>
    </div>
    <ol className="steps">{steps.map((label, i) => <li key={label} aria-current={i === step ? 'step' : undefined} className={i <= step ? 'current' : ''}><b>{i < step ? <Check size={15}/> : i + 1}</b><span>{label}</span></li>)}</ol>
    <form className="panel field-stack" onSubmit={e => { e.preventDefault(); if (step < 3) void next() }}>
      <h2 className="sr-only">{steps[step]}</h2>
      {step === 0 && <>
        <details className="form-import">
          <summary>외부 설문 가져오기</summary>
          <div className="field-stack">
            <p className="hint">복제 권한이 있는 설문을 가져오세요. 새 응답과 추첨 응모는 sulMoon에 저장됩니다.</p>
            <label className="field">공개 Google Forms 주소<input type="text" inputMode="url" value={importUrl} onChange={e => setImportUrl(e.target.value)} maxLength={2048} placeholder="https://forms.gle/…"/></label>
            <div><button type="button" className="button outline" disabled={importBusy || !importUrl.trim()} onClick={() => loadImportedForm(true)}>Google Forms 읽기</button></div>
            <label className="field">문항 붙여넣기 (네이버폼 등)<textarea maxLength={200000} value={pastedQuestions} onChange={e => setPastedQuestions(e.target.value)} rows={4} placeholder={'[객관식 필수] 어떤 경품이 좋나요?\n- 커피 쿠폰\n- 상품권\n\n[장문형] 이유를 알려주세요.'}/></label>
            <p className="hint">문항 사이는 빈 줄로 나누고, 선택지는 질문 아래에 한 줄씩 넣으세요. [단답형], [장문형], [객관식], [체크박스]로 유형을 지정할 수 있습니다.</p>
            <div><button type="button" className="button outline" disabled={importBusy || !pastedQuestions.trim()} onClick={() => loadImportedForm(false)}>붙여넣은 문항 읽기</button></div>
            {importBusy && <p role="status">문항을 읽고 있습니다.</p>}
            {importError && <p className="notice error" role="alert">{importError}</p>}
            {imported && <section aria-label="가져온 문항 검토" className="field-stack">
              <strong>{imported.title && imported.title + ' · '}가져온 문항 {imported.questions.length}개</strong>
              {imported.skipped > 0 && <p className="notice">지원하지 않거나 한도를 초과한 항목 {imported.skipped}개는 빠졌습니다.</p>}
              <p className="hint">보기와 필수 설정을 확인하세요. 원본의 섹션 분기, 검증 규칙과 기타 입력은 복제되지 않습니다.</p>
              <ol className="import-questions">{imported.questions.map((question, index) => <li key={index}>
                <strong>{question.title}</strong> <small>{types[question.type]}{question.required ? ' · 필수' : ''}</small>
                {question.options.length > 0 && <ul>{question.options.map(option => <li key={option}>{option}</li>)}</ul>}
              </li>)}</ol>
              <div><button type="button" className="button primary" onClick={() => applyImportedForm(imported)}>초안에 적용</button></div>
            </section>}
          </div>
        </details>
        <label className="field">설문 제목<input required maxLength={120} value={draft.title} placeholder="설문의 제목을 입력하세요" onChange={e => patch({ title: e.target.value })}/></label>
        <label className="field">카테고리<select value={draft.category} onChange={e => patch({ category: e.target.value as Draft['category'] })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="field">설문 설명<textarea required maxLength={1500} value={draft.description} placeholder="참여자에게 설문을 소개해 주세요" onChange={e => patch({ description: e.target.value })}/></label>
        <div className="field-row">
          <label className="field">예상 소요 시간 (분)<input required type="number" min={1} max={180} value={draft.minutes || ''} onChange={e => patch({ minutes: +e.target.value })}/></label>
          <label className="field">마감 일시 (한국 표준시)<input required type="datetime-local" value={draft.deadline.slice(0, 16)} onChange={e => patch({ deadline: e.target.value ? e.target.value + ':00+09:00' : '' })}/></label>
        </div>
      </>}
      {step === 1 && <>
        <div className="mode-grid">
          <button type="button" className={draft.mode === 'internal' ? 'selected' : ''} onClick={() => patch({ mode: 'internal' })}><ClipboardList size={22}/>직접 만들기</button>
          <button type="button" className={draft.mode === 'external' ? 'selected' : ''} onClick={() => patch({ mode: 'external' })}><ExternalLink size={22}/>외부 링크 등록</button>
        </div>
        {draft.mode === 'external' ? <label className="field">외부 설문 주소<input type="url" required maxLength={2048} placeholder="https://forms.gle/…" value={draft.url} onChange={e => patch({ url: e.target.value })}/></label> : <>
          {draft.questions.map((q, index) => <div className="question-editor field-stack" key={q.id}>
            <div className="editor-header"><strong>문항 {index + 1}</strong><div className="actions">
              <button type="button" className="icon-button" aria-label="위로 이동" disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={16}/></button>
              <button type="button" className="icon-button" aria-label="아래로 이동" disabled={index === draft.questions.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16}/></button>
              <button type="button" className="icon-button" aria-label="문항 삭제" onClick={() => patch({ questions: draft.questions.filter(x => x.id !== q.id) })}><Trash2 size={16}/></button>
            </div></div>
            <label className="field">질문<input required value={q.title} maxLength={200} onChange={e => updateQuestion(index, { title: e.target.value })}/></label>
            <div className="field-row"><label className="field">문항 유형<select value={q.type} onChange={e => updateQuestion(index, {type: e.target.value as Question['type']})}>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><label className="choice"><input type="checkbox" checked={q.required} onChange={e => updateQuestion(index, { required: e.target.checked })}/>필수 응답</label></div>
            {(q.type === 'radio' || q.type === 'check') && <div className="field-stack">
              {q.options.map((option, i) => <div key={i} className="option-row"><label className="field">보기 {i + 1}<input required maxLength={150} value={option} onChange={e => updateQuestion(index, { options: q.options.map((o, j) => j === i ? e.target.value : o) })}/></label><button type="button" className="icon-button" aria-label={'보기 ' + (i + 1) + ' 삭제'} disabled={q.options.length <= 2} onClick={() => updateQuestion(index, { options: q.options.filter((_, j) => j !== i) })}><Trash2 size={16}/></button></div>)}
              <button type="button" className="button outline" disabled={q.options.length >= 20} onClick={() => updateQuestion(index, { options: [...q.options, ''] })}>보기 추가</button>
            </div>}
          </div>)}
          <div className="actions">
            <button type="button" className="button outline" disabled={draft.questions.length >= maxQuestions} onClick={() => patch({ questions: [...draft.questions, { id: identifier(), title: '', type: 'short', required: true, options: ['', ''] }] })}><Plus size={17}/>문항 추가</button>
            <button type="button" className="button outline" disabled={!draft.questions.length} onClick={() => { setAnswers({}); setPreview(!preview) }}><Eye size={17}/>{preview ? '미리보기 닫기' : '응답 화면 미리보기'}</button>
          </div>
        </>}
      </>}
      {step === 2 && <>
        <div className="prize-grid">{Object.entries(prizes).map(([key, p]) => <button type="button" className={draft.prize === key ? 'selected' : ''} key={key} onClick={() => patch({ prize: key as Prize })}><PrizeIcon prize={key as Prize}/><strong>{p.label}</strong><span>{p.name}</span><b>{won(p.unit)}</b></button>)}</div>
        <label className="field">당첨 인원<input required type="number" min={1} max={1000} value={draft.winners || ''} onChange={e => patch({ winners: +e.target.value })}/></label>
      </>}
      {step === 3 && price && <>
        <SurveyCard variant="preview" survey={{ ...draft, created: new Date().toISOString() }}/>
        <p className="notice"><Gift size={17}/>테스트 결제입니다. 실제로 청구되거나 상품이 발송되지 않습니다.</p>
        <dl className="receipt"><div><dt>상품 단가</dt><dd>{won(price.unit)}</dd></div><div><dt>경품 금액 ({price.quantity}개)</dt><dd>{won(price.subtotal)}</dd></div><div><dt>플랫폼 수수료 ({Math.round(price.rate * 100)}%)</dt><dd>{won(price.fee)}</dd></div><div><dt>총 결제액</dt><dd>{won(price.total)}</dd></div></dl>
        <div className="actions"><button type="button" className="button primary" disabled={busy} onClick={() => pay('success')}>테스트 결제 및 게시</button><button type="button" className="button outline" disabled={busy} onClick={() => pay('failure')}>결제 실패 테스트</button><button type="button" className="button outline" disabled={busy} onClick={() => pay('cancel')}>결제 취소</button></div>
      </>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="wizard-actions">
        {step === 0 && <button type="button" className="button outline" onClick={onClose}>닫기</button>}
        {step > 0 && <button type="button" className="button outline" disabled={busy} onClick={() => {setStep(step - 1);setError('');setPreview(false)}}><ArrowLeft size={16}/>이전</button>}
        {step < 3 && <button className="button primary" disabled={busy || !draft.id} onClick={() => setPreview(false)}>다음 단계<ArrowRight size={16}/></button>}
      </div>
    </form>
    {step === 1 && preview && draft.mode === 'internal' && <section className="panel"><h2>응답 화면 미리보기</h2><QuestionForm questions={draft.questions} answers={answers} onChange={setAnswers}/></section>}
    </div>
    <SurveyAssistant draft={draft} open={assistantOpen} remaining={maxQuestions - draft.questions.length}
      canApply={!!draft.id && !busy}
      onApply={questions => {
        patch({ mode: 'internal', questions: [...draft.questions, ...questions.map(q => ({
          ...q, id: identifier(), options: q.options.length ? q.options : ['', ''],
        }))] })
        setPrice(undefined)
        setPreview(false)
        setError('')
        if (step > 0) setStep(1)
      }}
      onRestore={openDraft} onNew={() => openDraft({ ...initial, id: identifier() })}
      onClose={() => setAssistantOpen(false)}/>
  </div>
}
