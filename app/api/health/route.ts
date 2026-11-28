import { NextResponse } from 'next/server'
import { readState } from '@/lib/db'
import { supabaseConfigured, googleEnabled } from '@/lib/auth'
import { emailLoginEnabled } from '@/lib/email-auth'
import { readOnlyPreview } from '@/lib/runtime'

export const dynamic = 'force-dynamic'

export async function GET() {
  const auth = supabaseConfigured || emailLoginEnabled
  const google = googleEnabled
  const headers = { 'Cache-Control': 'no-store' }
  if (readOnlyPreview()) return NextResponse.json({ mode: 'preview', database: false, auth, google }, { headers })
  try {
    await readState()
    return NextResponse.json({ mode: process.env.DATABASE_URL ? 'postgres' : 'local', database: true, auth, google }, { headers })
  } catch {
    return NextResponse.json({ mode: 'unavailable', database: false, auth, google }, { status: 503, headers })
  }
}
