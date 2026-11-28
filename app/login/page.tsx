import { authReturn } from '@/lib/auth-return'
import Login from '@/components/login'
import { currentUser, demoEnabled, googleEnabled } from '@/lib/auth'
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  const target = authReturn(next)
  return <main className="wrap inner"><Login demo={demoEnabled} google={googleEnabled} googleError={error === 'google'} loggedIn={(await currentUser())?.email || ''} next={target}/></main>
}
