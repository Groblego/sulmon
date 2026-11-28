import { NextRequest, NextResponse } from 'next/server'
import { exchangeCode } from '@/lib/auth'
import { authReturn } from '@/lib/auth-return'
import { publicOrigin } from '@/lib/share-meta'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = authReturn(request.cookies.get('sulmon-oauth-return')?.value)
  const origin = await publicOrigin()
  const login = new URL('/login', origin)
  login.searchParams.set('next', next)
  login.searchParams.set('error', 'google')
  const redirect = code && await exchangeCode(code) ? new URL(next, origin) : login
  const response = NextResponse.redirect(redirect)
  response.cookies.set('sulmon-oauth-return', '', { path: '/auth/callback', maxAge: 0 })
  return response
}
