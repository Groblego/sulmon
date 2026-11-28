'use client'
import { useState } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'

export default function Share({ id, title, compact = false }: { id: string; title: string; compact?: boolean }) {
  const [message, setMessage] = useState('')
  const [show, setShow] = useState(false)
  const [url, setUrl] = useState('')
  const link = () => new URL('/surveys/' + id, window.location.origin).href
  async function nativeShare() {
    try { await navigator.share({ title, url: link() }) }
    catch (error) { if (!(error instanceof Error && error.name === 'AbortError')) setUrl(link()) }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link())
      setMessage('복사됨')
    } catch {
      setUrl(link())
      setMessage('주소를 길게 눌러 복사해 주세요.')
    }
  }
  const actions = <>
    {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && show && <button type="button" className="quiet" onClick={nativeShare}><Share2 size={15}/>기기에서 공유</button>}
    <button type="button" className="quiet" onClick={copy}>{message === '복사됨' ? <Check size={15}/> : <Copy size={15}/>}<span>{message === '복사됨' ? '복사됨' : '링크 복사'}</span></button>
    {url && <input aria-label="공유 주소" readOnly value={url} onFocus={e => e.target.select()}/>}
  </>
  return <div className="share" onKeyDown={e => { if (e.key === 'Escape' && show) { e.stopPropagation(); setShow(false); e.currentTarget.querySelector('button')?.focus() } }}>
    {compact ? <>
      <button type="button" className="quiet share-toggle" aria-label="공유" aria-expanded={show} onClick={() => { setShow(!show); if (!show && typeof navigator.share === 'function') void nativeShare() }}><Share2 size={17}/></button>
      {show && <div className="share-menu">{actions}</div>}
    </> : actions}
    <span className="sr-only" aria-live="polite">{message}</span>
  </div>
}
