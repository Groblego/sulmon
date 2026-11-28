'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Download, Eye, Gift, Plus, Sparkles, Trash2 } from 'lucide-react'
import SurveyCard, { PrizeIcon } from './card'
import QuestionForm from './question-form'
import Attachments from './attachments'
import { attachmentTypes, maxAttachments, maxAttachmentBytes, type Attachment } from '@/lib/attachment-types'
import SurveyAssistant from './survey-assistant'
import { maxQuestions, questionTypes as types } from '@/lib/survey-workspace'
import { categories, hasChoices, prizes, won, type Answers, type Draft, type Prize, type Question, type Quote } from '@/lib/domain'
import { send } from '@/lib/client'
import type { ImportedForm } from '@/lib/google-forms'

const steps = ['기본 정보', '설문 설정', '경품 선택', '확인 및 결제']
const initial: Draft = { id: '', title: '', category: '대학생', description: '', minutes: 5, deadline: '', mode: 'internal', url: '', questions: [], prize: 'coffee', winners: 10 }
const identifier = () => globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')

export default function Register({ storageKey }: { storageKey: string }) {
  const [draft, setDraft] = useState(initial)
  const [uploading, setUploading] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [checkout, setCheckout] = useState<{ checkoutId: string; quote: Quote }>()
  const price = checkout?.quote
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [importUrl, setImportUrl] = useState<string>()
  const [importing, setImporting] = useState(false)
  const [preview, setPreview] = useState(false)
  const [answers, setAnswers] = useState<Answers>({})
  const router = useRouter()
  const editingQuestions = step === 1 || (step === 0 && draft.questions.length > 0)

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
  function openDraft(next: Draft) {
    if (importing || uploading) return
    if (hasDraftToReplace(next) && !window.confirm('현재 작성 중인 내용 대신 선택한 설문을 열까요?')) return
    persist(next)
    setImportUrl(undefined)
    setStep(0)
    setError('')
    setCheckout(undefined)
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
      if (step === 0 && (importUrl ?? draft.url).trim()) {
        throw new Error('입력한 링크를 가져오려면 Google Forms 가져오기를 눌러 주세요. 직접 작성하려면 링크를 지워 주세요.')
      }
      if (step === 0 && (!draft.title.trim() || !draft.description.trim() || !(Date.parse(draft.deadline) > Date.now()))) throw new Error('제목, 설명과 미래 마감 일시를 입력해 주세요.')
      if (step === 1 && draft.questions.some(q => q.importIssue)) {
        throw new Error('Google Forms에서 가져온 검토 필요 항목을 먼저 확인해 주세요.')
      }
      if (step === 1 && (!draft.questions.some(q => q.type !== 'info') || draft.questions.some(q =>
        !q.title.trim() || (hasChoices(q.type) && (q.options.length + Number(!!q.allowOther) < 2 || q.options.some(o => !o.trim()) || new Set(q.options).size !== q.options.length))
      ))) throw new Error('문항을 추가하고 질문과 서로 다른 보기 두 개 이상을 입력해 주세요.')
      if (step === 1 && draft.mode === 'external') patch({ mode: 'internal', url: '' })
      if (step === 2) {
        setBusy(true)
        setCheckout(await send<{ checkoutId: string; quote: Quote }>({ action: 'prepare-checkout', draft: { ...draft, mode: 'internal', url: '' } }))
      }
      setStep(step + 1)
      document.getElementById('survey-builder')?.scrollIntoView({ block: 'start' })
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  async function upload(file: File) {
    setError('')
    if (file.size > maxAttachmentBytes) { setError('파일당 최대 3MB까지 올릴 수 있습니다.'); return }
    setUploading(true)
    const data = new FormData()
    data.set('file', file)
    try {
      const result = await fetch('/api/attachments', { method: 'POST', headers: { 'x-sulmoon-upload': '1' }, body: data })
      if (!result.ok) throw new Error((await result.json().catch(() => null))?.error || '자료를 올리지 못했습니다.')
      const attachment: Attachment = await result.json()
      persistAttachment(items => [...items, attachment])
    } catch (error) { setError((error as Error).message) }
    finally { setUploading(false) }
  }
  function persistAttachment(update: (items: Attachment[]) => Attachment[]) {
    setDraft(current => {
      const next = { ...current, attachments: update(current.attachments || []) }
      try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch {}
      return next
    })
  }
  async function removeAttachment(id: string) {
    setError('')
    setUploading(true)
    try {
      const response = await fetch('/api/attachments/' + id, { method: 'DELETE', headers: { 'x-sulmoon-upload': '1' } })
      if (!response.ok) throw new Error('자료를 삭제하지 못했습니다.')
      persistAttachment(items => items.filter(item => item.id !== id))
    } catch (error) { setError((error as Error).message) }
    finally { setUploading(false) }
  }
  async function importForm() {
    const url = (importUrl ?? draft.url).trim()
    if (!url || importing || uploading) return
    if (draft.questions.length && !window.confirm('현재 문항을 Google Forms 문항으로 바꿀까요?')) return
    setImporting(true)
    setError('')
    try {
      const form = await send<ImportedForm>({ action: 'import-google-form', url })
      patch({ title: form.title, description: form.description || draft.description, questions: form.questions, mode: 'internal', url: '' })
      setImportUrl('')
      setStep(0)
      setPreview(false)
      setAnswers({})
    } catch (e) { setError((e as Error).message) }
    finally { setImporting(false) }
  }
  async function pay(outcome: string) {
    if (!checkout) return
    setBusy(true)
    setError('')
    try {
      const { id } = await send<{id: string}>({ action: 'complete-test-checkout', checkoutId: checkout.checkoutId, outcome })
      try { localStorage.removeItem(storageKey) } catch {}
      router.push('/surveys/' + id)
      router.refresh()
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  return <div className="register-layout" data-assistant-open={assistantOpen}>
    <div id="survey-builder" className="register" data-preview={step === 1 && preview && draft.mode === 'internal'}>
    <div className="register-tools">
      <button type="button" className="button outline" aria-expanded={assistantOpen} aria-controls="survey-assistant" onClick={() => setAssistantOpen(!assistantOpen)}><Sparkles size={16}/>GPT 설문 도우미</button>
    </div>
    <ol className="steps">{steps.map((label, i) => <li key={label} aria-current={i === step ? 'step' : undefined} className={i <= step ? 'current' : ''}><b>{i < step ? <Check size={15}/> : i + 1}</b><span>{label}</span></li>)}</ol>
    <form className="panel field-stack" onSubmit={e => { e.preventDefault(); if (step < 3 && !importing && !uploading) void next() }}>
      <h2>{steps[step]}</h2>
      {step === 0 && <fieldset className="field-stack" disabled={importing}>
        <label className="field">Google Forms 응답 링크<input inputMode="url" maxLength={2048} placeholder="forms.gle/… 또는 docs.google.com/forms/…" value={importUrl ?? draft.url} onChange={e => setImportUrl(e.target.value)}/></label>
        <div className="actions"><button type="button" className="button outline" disabled={uploading || !(importUrl ?? draft.url).trim() || !draft.id} onClick={importForm}><Download size={17}/>{importing ? '가져오는 중…' : 'Google Forms 가져오기'}</button></div>
        <label className="field">설문 제목<input required maxLength={120} value={draft.title} placeholder="설문의 제목을 입력하세요" onChange={e => patch({ title: e.target.value })}/></label>
        <label className="field">카테고리<select value={draft.category} onChange={e => patch({ category: e.target.value as Draft['category'] })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="field">설문 설명<textarea required maxLength={1500} value={draft.description} placeholder="참여자에게 설문을 소개해 주세요" onChange={e => patch({ description: e.target.value })}/></label>
        <fieldset className="attachment-editor" disabled={uploading}>
          <legend>참고 자료</legend>
          <p>참여자가 볼 이미지, 영상, PDF, TXT를 올릴 수 있어요. 최대 3개, 파일당 3MB입니다.</p>
          <label className="field">첨부 파일<input type="file" accept={Object.keys(attachmentTypes).join(',')} disabled={!draft.id || (draft.attachments?.length ?? 0) >= maxAttachments} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void upload(file)
          }}/></label>
          {uploading && <p role="status">첨부 자료를 처리하고 있습니다.</p>}
          <Attachments items={draft.attachments} onRemove={removeAttachment}/>
        </fieldset>
        <div className="field-row">
          <label className="field">예상 소요 시간 (분)<input required type="number" min={1} max={180} value={draft.minutes || ''} onChange={e => patch({ minutes: +e.target.value })}/></label>
          <label className="field">마감 일시 (한국 표준시)<input required type="datetime-local" value={draft.deadline.slice(0, 16)} onChange={e => patch({ deadline: e.target.value ? e.target.value + ':00+09:00' : '' })}/></label>
        </div>
      </fieldset>}
      {editingQuestions && <fieldset className="field-stack" disabled={importing || uploading}>
          {step === 0 && <legend>문항 확인 및 편집 ({draft.questions.length}개)</legend>}
          {draft.questions.some(q => q.importIssue) && <p className="notice" role="status">
            가져오지 못한 설정이 있습니다. 표시된 항목의 문항 유형과 응답 방식을 수정한 뒤 확인해 주세요.
          </p>}
          {draft.questions.map((q, index) => <div className="question-editor field-stack" key={q.id}>
            <div className="editor-header"><strong>{q.type === 'info' ? '안내문' : '문항'} {index + 1}</strong><div className="actions">
              <button type="button" className="icon-button" aria-label="위로 이동" disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={16}/></button>
              <button type="button" className="icon-button" aria-label="아래로 이동" disabled={index === draft.questions.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16}/></button>
              <button type="button" className="icon-button" aria-label="문항 삭제" onClick={() => patch({ questions: draft.questions.filter(x => x.id !== q.id) })}><Trash2 size={16}/></button>
            </div></div>
            {q.importIssue && <div className="notice field-stack">
              <p>{q.importIssue} 제목과 설명을 확인하고 필요한 보기를 직접 추가해 주세요.</p>
              <div className="actions"><button type="button" className="button outline" onClick={() => updateQuestion(index, { importIssue: undefined })}>이 항목 확인 완료</button></div>
            </div>}
            <label className="field">{q.type === 'info' ? '안내 제목' : '질문'}<input required value={q.title} maxLength={200} onChange={e => updateQuestion(index, { title: e.target.value })}/></label>
            <label className="field">문항 설명 (선택)<textarea rows={2} value={q.description ?? ''} maxLength={1000} onChange={e => updateQuestion(index, { description: e.target.value })}/></label>
            <div className="field-row"><label className="field">문항 유형<select value={q.type} onChange={e => {
              const type = e.target.value as Question['type']
              updateQuestion(index, {
                type, required: type !== 'info' && q.required,
                allowOther: type === 'radio' || type === 'check' ? q.allowOther : undefined,
                options: type === 'dropdown' && q.options.length < 2 ? [...q.options, ...Array<string>(2 - q.options.length).fill('')] : q.options,
              })
            }}>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>{q.type !== 'info' && <label className="choice"><input type="checkbox" checked={q.required} onChange={e => updateQuestion(index, { required: e.target.checked })}/>필수 응답</label>}</div>
            {hasChoices(q.type) && <div className="field-stack">
              {q.options.map((option, i) => <div key={i} className="option-row"><label className="field">보기 {i + 1}<input required maxLength={150} value={option} onChange={e => updateQuestion(index, { options: q.options.map((o, j) => j === i ? e.target.value : o) })}/></label><button type="button" className="icon-button" aria-label={'보기 ' + (i + 1) + ' 삭제'} disabled={q.options.length + Number(!!q.allowOther) <= 2} onClick={() => updateQuestion(index, { options: q.options.filter((_, j) => j !== i) })}><Trash2 size={16}/></button></div>)}
              <button type="button" className="button outline" disabled={q.options.length + Number(!!q.allowOther) >= 20} onClick={() => updateQuestion(index, { options: [...q.options, ''] })}>보기 추가</button>
              {q.type !== 'dropdown' && <label className="choice"><input type="checkbox" checked={!!q.allowOther} disabled={!q.allowOther && q.options.length >= 20}
                onChange={e => updateQuestion(index, { allowOther: e.target.checked })}/>기타 (직접 입력) 허용</label>}
            </div>}
          </div>)}
          <div className="actions">
            <button type="button" className="button outline" disabled={draft.questions.length >= maxQuestions} onClick={() => patch({ questions: [...draft.questions, { id: identifier(), title: '', type: 'short', required: true, options: ['', ''] }] })}><Plus size={17}/>문항 추가</button>
            {step === 1 && <button type="button" className="button outline" disabled={!draft.questions.length} onClick={() => { setAnswers({}); setPreview(!preview) }}><Eye size={17}/>{preview ? '미리보기 닫기' : '응답 화면 미리보기'}</button>}
          </div>
      </fieldset>}
      {step === 2 && <>
        <div className="prize-grid">{Object.entries(prizes).map(([key, p]) => <button type="button" className={draft.prize === key ? 'selected' : ''} key={key} onClick={() => patch({ prize: key as Prize })}><PrizeIcon prize={key as Prize}/><strong>{p.label}</strong><span>{p.name}</span><b>{won(p.unit)}</b></button>)}</div>
        <label className="field">당첨 인원<input required type="number" min={1} max={1000} value={draft.winners || ''} onChange={e => patch({ winners: +e.target.value })}/></label>
      </>}
      {step === 3 && price && <>
        <SurveyCard variant="preview" survey={{ ...draft, created: new Date().toISOString() }}/>
        <Attachments items={draft.attachments}/>
        <details>
          <summary>게시할 문항 확인 ({draft.questions.length}개)</summary>
          <fieldset disabled><QuestionForm questions={draft.questions} answers={{}} onChange={() => {}}/></fieldset>
        </details>
        <div className="actions"><button type="button" className="button outline" disabled={busy} onClick={() => { setError(''); setStep(1) }}>문항 수정</button></div>
        <p className="notice"><Gift size={17}/>테스트 결제입니다. 실제로 청구되거나 상품이 발송되지 않습니다.</p>
        <dl className="receipt"><div><dt>상품 단가</dt><dd>{won(price.unit)}</dd></div><div><dt>경품 금액 ({price.quantity}개)</dt><dd>{won(price.subtotal)}</dd></div><div><dt>플랫폼 수수료 ({Math.round(price.rate * 100)}%)</dt><dd>{won(price.fee)}</dd></div><div><dt>총 결제액</dt><dd>{won(price.total)}</dd></div></dl>
        <div className="actions"><button type="button" className="button primary" disabled={busy} onClick={() => pay('success')}>테스트 결제 및 게시</button><button type="button" className="button outline" disabled={busy} onClick={() => pay('failure')}>결제 실패 테스트</button><button type="button" className="button outline" disabled={busy} onClick={() => pay('cancel')}>결제 취소</button></div>
      </>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="wizard-actions">
        {step > 0 && <button type="button" className="button outline" disabled={busy} onClick={() => {setStep(step - 1);setError('');setPreview(false)}}><ArrowLeft size={16}/>이전</button>}
        {step < 3 && <button className="button primary" disabled={busy || uploading || importing || !draft.id} onClick={() => setPreview(false)}>다음 단계<ArrowRight size={16}/></button>}
      </div>
    </form>
    {step === 1 && preview && draft.mode === 'internal' && <section className="panel builder-preview"><h2>응답 화면 미리보기</h2><p>{draft.description}</p><Attachments items={draft.attachments}/><QuestionForm questions={draft.questions} answers={answers} onChange={setAnswers}/></section>}
    </div>
    <SurveyAssistant draft={draft} open={assistantOpen} remaining={maxQuestions - draft.questions.length}
      canApply={!!draft.id && !busy && !uploading && !importing}
      onApply={questions => {
        patch({ mode: 'internal', questions: [...draft.questions, ...questions.map(q => ({
          ...q, id: identifier(), options: q.options.length ? q.options : ['', ''],
        }))] })
        setCheckout(undefined)
        setPreview(false)
        setError('')
        if (step > 0) setStep(1)
      }}
      onRestore={next => { if (!uploading) openDraft(next) }} onNew={() => { if (!uploading) openDraft({ ...initial, id: identifier() }) }}
      onClose={() => setAssistantOpen(false)}/>
  </div>
}
