import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { authReturn } from './auth-return'
import { readOnlyPreview } from './runtime'
import { currentEmailUser, emailLoginEnabled, revokeEmailSession } from './email-auth'

const globals = globalThis as typeof globalThis & { sulmonDemoKey?: string }
const demoKey = process.env.DEMO_SESSION_SECRET || (globals.sulmonDemoKey ??= randomBytes(32).toString('hex'))
export const supabaseConfigured = !readOnlyPreview() && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
function googleOrigin() {
  if (!process.env.APP_URL) return null
  try {
    const url = new URL(process.env.APP_URL)
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return url.origin
  } catch { /* Invalid deployment setting leaves Google sign-in unavailable. */ }
  return null
}

const configuredGoogleOrigin = googleOrigin()
export const googleConfigChecks = {
  productionDatabaseConfigured: !readOnlyPreview(),
  googleFlagEnabled: process.env.ENABLE_GOOGLE_LOGIN === 'true',
  appUrlValid: configuredGoogleOrigin !== null,
  supabaseUrlPresent: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKeyPresent: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
}
export const googleLoginOrigin = supabaseConfigured && googleConfigChecks.googleFlagEnabled ? configuredGoogleOrigin : null
export const googleEnabled = googleLoginOrigin !== null
export const demoEnabled = !readOnlyPreview() && !emailLoginEnabled && !supabaseConfigured && !process.env.DATABASE_URL && (process.env.NODE_ENV !== 'production' || process.env.DEMO_MODE === 'true')
const accounts = { owner: 'owner@example.test', guest: 'guest@example.test' } as const

async function supabase() {
  const jar = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: values => values.forEach(({ name, value, options }) => jar.set(name, value, options)) }
  })
}
const sign = (value: string) => createHmac('sha256', demoKey).update(value).digest('hex')
export async function currentUser() {
  if (supabaseConfigured) {
    // Server Components cannot write refreshed cookies. Auth RPCs and the proxy can.
    const jar = await cookies()
    if (jar.getAll().some(c => /^sb-.*-auth-token(?:\.\d+)?$/.test(c.name))) {
      const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        cookies: { getAll: () => jar.getAll(), setAll: () => {} }
      })
      const { data: { user } } = await client.auth.getUser()
      if (user) return { id: user.id, email: user.email || '' }
    }
  }
  if (emailLoginEnabled) return currentEmailUser()
  if (!demoEnabled) return null
  const value = (await cookies()).get('sulmon-demo')?.value || ''
  const [account, exp, signature] = value.split('.')
  if (!Object.hasOwn(accounts, account) || !Number.isFinite(Number(exp)) || Number(exp) <= Date.now() || !/^[a-f0-9]{64}$/.test(signature || '')) return null
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(sign(account + '.' + exp), 'hex'))) return null
  return { id: 'demo-' + account, email: accounts[account as keyof typeof accounts] }
}
export async function login(body: Record<string, unknown>) {
  if (emailLoginEnabled) throw new Error('이메일 인증번호로 로그인해 주세요.')
  if (!demoEnabled) throw new Error('Google로 계속하기를 이용해 주세요.')
  if (typeof body.account !== 'string' || !Object.hasOwn(accounts, body.account)) throw new Error('테스트용 계정을 선택해 주세요.')
  const value = body.account + '.' + (Date.now() + 86400000)
  ;(await cookies()).set('sulmon-demo', value + '.' + sign(value), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 86400, secure: process.env.APP_URL?.startsWith('https://') })
  return {}
}
export async function logout() {
  if (emailLoginEnabled) await revokeEmailSession()
  const jar = await cookies()
  if (supabaseConfigured && jar.getAll().some(c => /^sb-.*-auth-token(?:\.\d+)?$/.test(c.name))) {
    await (await supabase()).auth.signOut()
  }
  jar.delete('sulmon-demo')
}

export async function googleLogin(next: unknown) {
  if (!googleLoginOrigin) throw new Error('Google 로그인을 사용할 수 없습니다.')
  const callback = new URL('/auth/callback', googleLoginOrigin)
  const client = await supabase()
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: callback.href, skipBrowserRedirect: true }
  })
  if (error || !data.url) throw new Error('Google 로그인을 시작할 수 없습니다.')
  ;(await cookies()).set('sulmon-oauth-return', authReturn(next), {
    httpOnly: true, sameSite: 'lax', secure: callback.protocol === 'https:', path: '/auth/callback', maxAge: 600
  })
  return { url: data.url }
}

export async function exchangeCode(code: string) {
  if (!googleEnabled) return false
  const { error } = await (await supabase()).auth.exchangeCodeForSession(code)
  return !error
}
