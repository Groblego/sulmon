'use client'

import { useEffect, useState } from 'react'
import { Archive, Sparkles, X } from 'lucide-react'
import { send } from '@/lib/client'
import type { Draft } from '@/lib/domain'
import { maxGeneratedQuestions, maxPromptLength, questionTypes, type PromptResult, type SavedItem, type SuggestedQuestion, type SurveyWorkspace } from '@/lib/survey-workspace'

type Props = {
  draft: Draft
  open: boolean
  remaining: number
  canApply: boolean
  onApply: (questions: SuggestedQuestion[]) => void
  onRestore: (draft: Draft) => void
  onNew: () => void
  onClose: () => void
}

export default function SurveyAssistant({ draft, open, remaining, canApply, onApply, onRestore, onNew, onClose }: Props) {
  const [tab, setTab] = useState<'generate' | 'archive'>('generate')
  const [prompt, setPrompt] = useState('')
  const [count, setCount] = useState('5')
  const [result, setResult] = useState<SavedItem<PromptResult>>()
  const [workspace, setWorkspace] = useState<SurveyWorkspace>({ drafts: [], prompts: [] })
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const archiveOpen = open && tab === 'archive'

  useEffect(() => {
    if (!archiveOpen) return
    let active = true
    setLoading(true)
    setError('')
    send<SurveyWorkspace>({ action: 'survey-workspace' })
      .then(data => { if (active) setWorkspace(data) })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [archiveOpen])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try { await action() }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  function openPrompt(item: SavedItem<PromptResult>) {
    setPrompt(item.data.prompt)
    setCount(String(item.data.count))
    setResult(item)
    setMessage('')
    setTab('generate')
  }

  return <aside id="survey-assistant" className="survey-assistant field-stack" hidden={!open} aria-labelledby="assistant-heading">
    <div className="editor-header">
      <h2 id="assistant-heading"><Sparkles size={18}/>GPT 설문 도우미</h2>
      <button type="button" className="icon-button" aria-label="GPT 도우미 닫기" onClick={onClose}><X size={16}/></button>
    </div>
    <div className="actions" aria-label="GPT 도우미 화면">
      <button type="button" className={tab === 'generate' ? 'button primary' : 'button outline'} aria-pressed={tab === 'generate'} disabled={busy} onClick={() => { setMessage(''); setError(''); setTab('generate') }}>문항 생성</button>
      <button type="button" className={tab === 'archive' ? 'button primary' : 'button outline'} aria-pressed={tab === 'archive'} disabled={busy} onClick={() => { setMessage(''); setError(''); setTab('archive') }}><Archive size={16}/>보관함</button>
    </div>
    {tab === 'generate' ? <>
      <form className="field-stack" onSubmit={e => {
        e.preventDefault()
        void run(async () => {
          setResult(await send<SavedItem<PromptResult>>({ action: 'generate-survey-questions', prompt, count: Number(count), context: { title: draft.title, category: draft.category, description: draft.description } }))
          setMessage('프롬프트와 생성 문항을 보관함에 저장했습니다.')
        })
      }}>
        <label className="field">문항 수<input required type="number" min={1} max={maxGeneratedQuestions} value={count} onChange={e => setCount(e.target.value)}/></label>
        <label className="field">문항 초안<textarea required maxLength={maxPromptLength} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="예: 카페 방문 빈도, 음료 만족도, 개선 의견"/></label>
        <button className="button primary" disabled={busy || !prompt.trim()}><Sparkles size={16}/>{busy ? '생성 중…' : 'GPT로 문항 만들기'}</button>
      </form>
      {result && <div className="field-stack">
        <h3>생성 문항 미리보기</h3>
        <ol className="assistant-results">{result.data.questions.map((q, index) => <li key={index}>
          <strong>{q.title}</strong>
          <small>{questionTypes[q.type]} · {q.required ? '필수' : '선택'}</small>
          {!!q.options.length && <ul>{q.options.map(option => <li key={option}>{option}</li>)}</ul>}
        </li>)}</ol>
        <button type="button" className="button outline" disabled={busy || !canApply || result.data.questions.length > remaining} onClick={() => {
          onApply(result.data.questions)
          setResult(undefined)
          setMessage('설문 편집기에 문항을 추가했습니다.')
        }}>설문에 추가</button>
        {canApply && result.data.questions.length > remaining && <p>추가할 수 있는 문항이 {remaining}개 남았습니다.</p>}
      </div>}
    </> : <>
      <div className="actions">
        <button type="button" className="button outline" disabled={busy || loading || !draft.id || !canApply} onClick={() => void run(async () => {
          const item = await send<SavedItem<Draft>>({ action: 'save-survey-draft', draft })
          setWorkspace(current => ({ ...current, drafts: [item, ...current.drafts.filter(saved => saved.id !== item.id)] }))
          setMessage('현재 설문을 보관함에 저장했습니다.')
        })}>현재 설문 저장</button>
        <button type="button" className="button outline" disabled={busy || loading || !canApply} onClick={onNew}>새 설문</button>
      </div>
      {(busy || loading) && <p role="status">보관함 처리 중…</p>}
      <h3>임시 설문</h3>
      {!busy && !loading && !workspace.drafts.length && <p>저장된 임시 설문이 없습니다.</p>}
      {workspace.drafts.map(item => <div className="assistant-item" key={item.id}>
        <button type="button" className="button outline" disabled={busy || loading || !canApply} onClick={() => onRestore(item.data)}>{item.data.title.trim() || '제목 없는 설문'}</button>
        <button type="button" className="button outline" disabled={busy || loading} aria-label={'임시 설문 삭제: ' + (item.data.title.trim() || '제목 없는 설문')} onClick={() => void run(async () => {
          await send({ action: 'delete-survey-item', kind: 'draft', id: item.id })
          setWorkspace(current => ({ ...current, drafts: current.drafts.filter(saved => saved.id !== item.id) }))
        })}>삭제</button>
      </div>)}
      <h3>저장된 프롬프트</h3>
      {!busy && !loading && !workspace.prompts.length && <p>저장된 프롬프트가 없습니다.</p>}
      {workspace.prompts.map(item => <div className="assistant-item" key={item.id}>
        <button type="button" className="button outline" disabled={busy || loading} onClick={() => openPrompt(item)}>{item.data.prompt.slice(0, 80)}{item.data.prompt.length > 80 ? '…' : ''}</button>
        <button type="button" className="button outline" disabled={busy || loading} aria-label={'프롬프트 삭제: ' + item.data.prompt.slice(0, 80)} onClick={() => void run(async () => {
          await send({ action: 'delete-survey-item', kind: 'prompt', id: item.id })
          setWorkspace(current => ({ ...current, prompts: current.prompts.filter(saved => saved.id !== item.id) }))
          if (result?.id === item.id) setResult(undefined)
        })}>삭제</button>
      </div>)}
    </>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
  </aside>
}
