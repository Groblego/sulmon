import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: 'tester@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

test('Google PKCE 로그인, 설문 복귀, 취소 및 인앱 안내', async ({ page, browser, request }) => {
  let verifier = ''
  const fake = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://localhost')
    res.setHeader('Content-Type', 'application/json')
    if (url.pathname === '/auth/v1/authorize') {
      res.end(JSON.stringify({ provider: 'test-double' }))
    } else if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      let body = ''
      for await (const chunk of req) body += chunk
      const data = JSON.parse(body)
      verifier = data.code_verifier
      const expires = Math.floor(Date.now() / 1000) + 3600
      const token = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ exp: expires, sub: user.id }) + '.c2ln'
      res.end(JSON.stringify({ access_token: token, refresh_token: 'test-refresh', expires_in: 3600, token_type: 'bearer', user }))
    } else if (url.pathname === '/auth/v1/user') {
      res.end(JSON.stringify(user))
    } else {
      res.writeHead(404).end('{}')
    }
  })
  fake.listen(0, '127.0.0.1')
  await once(fake, 'listening')
  const mockAddress = fake.address()
  if (!mockAddress || typeof mockAddress === 'string') throw new Error('Mock server did not start')
  const supabase = 'http://127.0.0.1:' + mockAddress.port
  const port = 3111
  const origin = 'http://127.0.0.1:' + port
  const db = await mkdtemp(join(tmpdir(), 'sulmoon-google-test-'))
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, VERCEL: '', DATABASE_URL: '', RESEND_API_KEY: 'test-key', EMAIL_FROM: 'auth@example.test', EMAIL_AUTH_SECRET: 'test-secret-for-combined-email-google-mode', PGLITE_PATH: db, SEED_DEMO: 'true', DEMO_MODE: 'true',
      APP_URL: origin, NEXT_PUBLIC_SUPABASE_URL: supabase, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key', ENABLE_GOOGLE_LOGIN: 'true' },
    stdio: 'ignore'
  })
  try {
    await expect.poll(async () => request.get(origin + '/login').then(response => response.status(), () => 0), { timeout: 15000 }).toBe(200)
    const target = '/surveys/campus-life?participate=1'
    const login = origin + '/login?next=' + encodeURIComponent(target)
    await page.goto(login)
    await expect(page.getByRole('button', { name: '인증번호 받기' })).toBeVisible()
    await expect(page.getByLabel('비밀번호')).toHaveCount(0)
    const emailLogin = await page.request.post(origin + '/api/service', {
      data: { action: 'login', email: 'tester@example.test', password: 'test-password' }
    })
    expect(emailLogin.status()).toBe(400)
    expect(await emailLogin.json()).toEqual({ error: '이메일 인증번호로 로그인해 주세요.' })
    await page.getByRole('button', { name: 'Google로 계속하기' }).click()
    await page.waitForURL(url => url.origin === supabase && url.pathname === '/auth/v1/authorize')
    const parameters = new URL(page.url()).searchParams
    expect(parameters.get('provider')).toBe('google')
    expect(parameters.get('redirect_to')).toBe(origin + '/auth/callback')
    expect(parameters.get('code_challenge_method')).toBe('s256')
    await page.goto(origin + '/auth/callback?code=mock-code')
    await expect(page).toHaveURL(origin + target)
    expect(verifier).toMatch(/^[\w.-]{43,128}$/)
    await expect(page.getByText('설문 응답', { exact: true })).toBeVisible()

    const other = await browser.newPage({ userAgent: 'Mozilla/5.0 KAKAOTALK' })
    await other.goto(login)
    await expect(other.getByRole('button', { name: '로그인 주소 복사' })).toBeVisible()
    await expect(other.getByRole('button', { name: 'Google로 계속하기' })).toHaveCount(0)
    await other.goto(origin + '/auth/callback?error=access_denied')
    await expect(other.getByText('Google 로그인이 취소됐어요.')).toBeVisible()
    await other.close()
  } finally {
    if (server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    fake.closeAllConnections()
    await new Promise<void>(resolve => fake.close(() => resolve()))
    await rm(db, { recursive: true, force: true })
  }
})
