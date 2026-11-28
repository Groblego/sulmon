import { NextRequest, NextResponse } from 'next/server'
import { exchangeCode, googleLoginOrigin } from '@/lib/auth'
import { authReturn } from '@/lib/auth-return'
import { publicOrigin } from '@/lib/share-meta'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = authReturn(request.cookies.get('sulmon-oauth-return')?.value)
  const origin = googleLoginOrigin || await publicOrigin()
  const login = new URL('/login', origin)
  login.searchParams.set('next', next)
  const cancelled = request.nextUrl.searchParams.get('error') === 'access_denied'
  login.searchParams.set('error', cancelled ? 'google-cancelled' : 'google')
  let redirect = login
  try {
    if (code && !cancelled && await exchangeCode(code)) redirect = new URL(next, origin)
  } catch {
    // The user can retry when the authentication provider is unreachable.
  }
  const response = NextResponse.redirect(redirect)
  response.cookies.set('sulmon-oauth-return', '', { path: '/auth/callback', maxAge: 0 })
  return response
}
