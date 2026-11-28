import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { resendConfigured } from '@/lib/runtime'

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  let response = NextResponse.next({ request })
  if (resendConfigured() || !url || !key || !request.cookies.getAll().some(c => /^sb-.*-auth-token(?:\.\d+)?$/.test(c.name))) return response
  const client = createServerClient(url, key, { cookies: {
    getAll: () => request.cookies.getAll(),
    setAll: values => {
      values.forEach(({ name, value }) => request.cookies.set(name, value))
      response = NextResponse.next({ request })
      values.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
    }
  } })
  await client.auth.getUser()
  return response
}
export const config = { matcher: ['/((?!_next/|.*\\.(?:png|woff2|svg|ico)$).*)'] }
