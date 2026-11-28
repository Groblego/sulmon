'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { send } from '@/lib/client'

export default function Login({ demo, google, googleError, loggedIn, next }: { demo: boolean; google: boolean; googleError: boolean; loggedIn: string; next: string }) {
  const router = useRouter()
  const [message, setMessage] = useState(googleError ? 'Google 로그인을 완료하지 못했습니다. 다시 시도해 주세요.' : '')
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
  return <section className="panel login-panel">
    <h1>{loggedIn ? '내 계정' : '로그인'}</h1>
    <p>{loggedIn || '설문을 등록하거나 경품 추첨에 응모하려면 로그인하세요.'}</p>
    {loggedIn ? <button className="button outline" disabled={busy} onClick={() => act('logout')}>로그아웃</button> : demo ?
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
    {google && !loggedIn && <button className="button outline" disabled={busy} onClick={() => act('google-login', { next })}>Google로 계속하기</button>}
    {message && <p role="status" className="notice">{message}</p>}
  </section>
}
