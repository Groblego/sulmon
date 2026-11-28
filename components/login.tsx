'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { send } from '@/lib/client'

export default function Login({ demo, googleOrigin, googleError, loggedIn, next }: { demo: boolean; googleOrigin: string | null; googleError?: 'google' | 'google-cancelled'; loggedIn: string; next: string }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [inApp, setInApp] = useState(false)
  const [copyText, setCopyText] = useState('')
  useEffect(() => setInApp(/KAKAOTALK|Instagram/i.test(navigator.userAgent)), [])
  const googlePage = googleOrigin ? new URL('/login?next=' + encodeURIComponent(next), googleOrigin).href : ''
  const [busy, setBusy] = useState(false)
  async function act(action: string, params: Record<string, unknown> = {}) {
    setBusy(true)
    setMessage('')
    try {
      const result = await send<{ confirmation?: boolean; url?: string }>({ action, ...params })
      if (result.url) { window.location.assign(result.url); return }
      if (result.confirmation) setMessage('가입 확인 이메일을 확인한 뒤 이 화면에서 로그인해 주세요.')
      else { router.replace(action === 'logout' ? '/login' : next); router.refresh() }
    } catch (error) { setMessage((error as Error).message) }
    finally { setBusy(false) }
  }
  async function startGoogle() {
    if (window.location.origin !== googleOrigin) {
      window.location.assign(googlePage)
      return
    }
    await act('google-login', { next })
  }
  async function copyGooglePage() {
    try {
      await navigator.clipboard.writeText(googlePage)
      setMessage('로그인 주소를 복사했어요.')
    } catch { setCopyText(googlePage) }
  }
  const errorMessage = googleError === 'google-cancelled' ? 'Google 로그인이 취소됐어요.' :
    googleError === 'google' ? 'Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.' : ''
  return <section className="panel login-panel">
    <h1>{loggedIn ? '내 계정' : '로그인'}</h1>
    <p>{loggedIn || '설문을 등록하거나 경품 추첨에 응모하려면 로그인하세요.'}</p>
    {loggedIn ? <div className="actions">
      {next !== '/' && <Link className="button primary" href={next}>계속하기</Link>}
      <button className="button outline" disabled={busy} onClick={() => act('logout')}>로그아웃</button>
    </div> : demo ?
      <div className="field-stack">
        <p className="notice">데모 환경입니다. 테스트용 계정을 선택하세요.</p>
        <button className="button primary" disabled={busy} onClick={() => act('login', { account: 'owner' })}>등록자 데모로 로그인</button>
        <button className="button outline" disabled={busy} onClick={() => act('login', { account: 'guest' })}>참여자 데모로 로그인</button>
      </div> : <form className="field-stack" onSubmit={e => {
        e.preventDefault()
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter!)
        act('login', { email: data.get('email'), password: data.get('password'), signup: data.get('signup') === 'true' })
      }}>
        <label className="field">이메일<input type="email" name="email" required autoComplete="email"/></label>
        <label className="field">비밀번호<input type="password" name="password" minLength={6} required autoComplete="current-password"/></label>
        <div className="actions"><button className="button primary" disabled={busy}>로그인</button><button className="button outline" disabled={busy} name="signup" value="true">회원가입</button></div>
      </form>}
    {googleOrigin && !loggedIn && (inApp ? <div className="field-stack">
      <p className="notice">Google 로그인은 Safari나 Chrome에서 진행하세요. 주소를 복사해 기본 브라우저에서 열면 원래 설문으로 돌아갈 수 있어요.</p>
      <button className="button outline" onClick={copyGooglePage}>로그인 주소 복사</button>
      {copyText && <label className="field">로그인 주소<input readOnly value={copyText} onFocus={e => e.target.select()}/></label>}
    </div> : <button className="button outline" disabled={busy} onClick={startGoogle}>Google로 계속하기</button>)}
    {(message || (!busy && errorMessage)) && <p role="status" className="notice">{message || errorMessage}</p>}
  </section>
}
