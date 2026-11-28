'use client'
import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { send } from '@/lib/client'

export default function Login({ demo, emailCode, googleOrigin, googleError, loggedIn, next }: { demo: boolean; emailCode: boolean; googleOrigin: string | null; googleError?: 'google' | 'google-cancelled'; loggedIn: string; next: string }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [inApp, setInApp] = useState(false)
  const [copyText, setCopyText] = useState('')
  useEffect(() => setInApp(/KAKAOTALK|Instagram/i.test(navigator.userAgent)), [])
  const googlePage = googleOrigin ? new URL('/login?next=' + encodeURIComponent(next), googleOrigin).href : ''
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')

  function changeEmail() {
    setSent(false)
    setCode('')
    setMessage('')
  }

  async function requestCode() {
    setBusy(true)
    setMessage('')
    try {
      await send({ action: 'send-email-code', email })
      setSent(true)
      setCode('')
      setMessage('이메일로 인증번호를 보냈습니다. 메일이 보이지 않으면 스팸함을 확인해 주세요.')
    } catch (error) { setMessage((error as Error).message) }
    finally { setBusy(false) }
  }

  function submitEmailCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sent) void act('verify-email-code', { email, code })
    else void requestCode()
  }
  async function act(action: string, params: Record<string, unknown> = {}) {
    setBusy(true)
    setMessage('')
    try {
      const result = await send<{ url?: string }>({ action, ...params })
      if (result.url) { window.location.assign(result.url); return }
      router.replace(action === 'logout' ? '/login' : next)
      router.refresh()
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
      </div> : emailCode ? <form className="field-stack" onSubmit={submitEmailCode}>
        <label className="field">이메일<input type="email" name="email" maxLength={254} required autoComplete="email" value={email} readOnly={sent || busy} onChange={e => setEmail(e.target.value)}/></label>
        {sent && <label className="field">인증번호<input type="text" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={e => setCode(e.target.value)}/></label>}
        <div className="actions">
          <button className="button primary" disabled={busy}>{sent ? '인증하고 로그인' : '인증번호 받기'}</button>
          {sent && <>
            <button type="button" className="button outline" disabled={busy} onClick={requestCode}>인증번호 다시 받기</button>
            <button type="button" className="button outline" disabled={busy} onClick={changeEmail}>이메일 변경</button>
          </>}
        </div>
            </form> : !googleOrigin ? <p className="notice">Google 로그인을 준비 중입니다.</p> : null}
    {googleOrigin && !loggedIn && (inApp ? <div className="field-stack">
      <p className="notice">Google 로그인은 Safari나 Chrome에서 진행하세요. 주소를 복사해 기본 브라우저에서 열면 원래 설문으로 돌아갈 수 있어요.</p>
      <button className="button outline" onClick={copyGooglePage}>로그인 주소 복사</button>
      {copyText && <label className="field">로그인 주소<input readOnly value={copyText} onFocus={e => e.target.select()}/></label>}
    </div> : <button className="button primary" disabled={busy} onClick={startGoogle}>Google로 계속하기</button>)}
    {(message || (!busy && errorMessage)) && <p role="status" className="notice">{message || errorMessage}</p>}
  </section>
}
