import 'server-only'
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { authTransaction } from './db'
import { readOnlyPreview, resendConfigured } from './runtime'

const cookieName = 'sulmon-email-session'
const minute = 60_000
const sessionSeconds = 7 * 24 * 60 * 60
export const emailLoginEnabled = !readOnlyPreview() && resendConfigured()

function readEmail(value: unknown) {
  if (!emailLoginEnabled) throw new Error('이메일 인증 로그인을 사용할 수 없습니다.')
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('올바른 이메일 주소를 입력해 주세요.')
  }
  return email
}

function otpHash(email: string, challenge: string, code: string) {
  return createHmac('sha256', process.env.EMAIL_AUTH_SECRET!).update(JSON.stringify([email, challenge, code])).digest('hex')
}

const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex')

export async function sendEmailCode(value: unknown) {
  const email = readEmail(value)
  const now = Date.now()
  const challenge = randomUUID()
  const code = randomInt(1_000_000).toString().padStart(6, '0')
  await authTransaction(async query => {
    const day = new Date(now).toISOString().slice(0, 10)
    const limit = await query(
      `INSERT INTO sulmon_private.email_rate AS rate (bucket, requests) VALUES ($1, 1)
       ON CONFLICT (bucket) DO UPDATE SET requests = rate.requests + 1
       WHERE rate.requests < 100 RETURNING requests`, [day],
    )
    if (!limit.rows.length) throw new Error('오늘의 이메일 발송 한도에 도달했습니다.')
    const saved = await query(
      `INSERT INTO sulmon_private.email_challenges AS previous
        (email, challenge, code_hash, expires_at, sent_at, window_start, requests, attempts)
       VALUES ($1, $2, $3, $4, $5, $5, 1, 0)
       ON CONFLICT (email) DO UPDATE SET
         challenge = EXCLUDED.challenge, code_hash = EXCLUDED.code_hash,
         expires_at = EXCLUDED.expires_at, sent_at = EXCLUDED.sent_at, attempts = 0,
         window_start = CASE WHEN previous.window_start <= $7 THEN EXCLUDED.sent_at ELSE previous.window_start END,
         requests = CASE WHEN previous.window_start <= $7 THEN 1 ELSE previous.requests + 1 END
       WHERE previous.sent_at <= $6 AND (previous.window_start <= $7 OR previous.requests < 5)
       RETURNING challenge`,
      [email, challenge, otpHash(email, challenge, code), now + 10 * minute, now, now - minute, now - 60 * minute],
    )
    if (!saved.rows.length) throw new Error('요청이 너무 많습니다. 잠시 후 인증번호를 다시 요청해 주세요.')
  })

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': challenge,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM, to: [email], subject: 'sulMoon 로그인 인증번호',
        text: `로그인 화면에 인증번호 ${code}를 입력하세요. 인증번호는 10분 동안 유효합니다.`,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error('Email delivery failed')
  } catch {
    await authTransaction(query => query(
      'UPDATE sulmon_private.email_challenges SET code_hash = NULL WHERE email = $1 AND challenge = $2',
      [email, challenge],
    ))
    throw new Error('인증번호를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
  return {}
}

export async function verifyEmailCode(value: unknown, input: unknown) {
  const email = readEmail(value)
  const code = typeof input === 'string' ? input.trim() : ''
  if (!/^\d{6}$/.test(code)) throw new Error('이메일로 받은 숫자 6자리를 입력해 주세요.')
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const verified = await authTransaction(async query => {
    const { rows: [row] } = await query(
      'SELECT challenge, code_hash, expires_at, attempts FROM sulmon_private.email_challenges WHERE email = $1 FOR UPDATE', [email],
    )
    if (!row?.code_hash || Number(row.expires_at) <= now || Number(row.attempts) >= 5) return false
    const expected = otpHash(email, row.challenge as string, code)
    if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(row.code_hash as string, 'hex'))) {
      await query('UPDATE sulmon_private.email_challenges SET attempts = attempts + 1 WHERE email = $1', [email])
      return false
    }
    await query('UPDATE sulmon_private.email_challenges SET code_hash = NULL WHERE email = $1', [email])
    await query('INSERT INTO sulmon_private.email_accounts (id, email) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING',
      ['email-' + randomUUID(), email])
    await query('DELETE FROM sulmon_private.email_sessions WHERE expires_at <= $1', [now])
    await query(
      `INSERT INTO sulmon_private.email_sessions (token_hash, account_id, expires_at)
       SELECT $1, id, $2 FROM sulmon_private.email_accounts WHERE email = $3`,
      [sessionHash(token), now + sessionSeconds * 1000, email],
    )
    return true
  })
  if (!verified) throw new Error('인증번호가 올바르지 않거나 만료됐습니다. 필요하면 다시 요청해 주세요.')
  ;(await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: sessionSeconds,
    secure: process.env.NODE_ENV === 'production' && !process.env.APP_URL?.startsWith('http://localhost:'),
  })
  return {}
}

export async function currentEmailUser() {
  const token = (await cookies()).get(cookieName)?.value
  if (!token || !/^[\w-]{43}$/.test(token)) return null
  const { rows: [row] } = await authTransaction(query => query(
    `SELECT a.id, a.email FROM sulmon_private.email_sessions s
     JOIN sulmon_private.email_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > $2`, [sessionHash(token), Date.now()],
  ))
  return row ? { id: row.id as string, email: row.email as string } : null
}

export async function revokeEmailSession() {
  const jar = await cookies()
  const token = jar.get(cookieName)?.value
  if (token && /^[\w-]{43}$/.test(token)) {
    await authTransaction(query => query('DELETE FROM sulmon_private.email_sessions WHERE token_hash = $1', [sessionHash(token)]))
  }
  jar.delete(cookieName)
}
