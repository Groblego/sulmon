import 'server-only'
import { headers } from 'next/headers'
export async function publicOrigin() {
  if (process.env.APP_URL) return new URL(process.env.APP_URL).origin
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000'
  const scheme = h.get('x-forwarded-proto') === 'https' ? 'https' : 'http'
  return new URL(scheme + '://' + host).origin
}
