import Link from 'next/link'
import { previewMessage, readOnlyPreview } from '@/lib/runtime'
import { authReturn } from '@/lib/auth-return'
import Login from '@/components/login'
import { currentUser, demoEnabled, googleEnabled } from '@/lib/auth'
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (readOnlyPreview()) return <main className="wrap inner"><section className="panel login-panel"><h1>로그인 준비 중</h1><p>{previewMessage}</p><Link className="button outline" href="/">설문 둘러보기</Link></section></main>
  const { next, error } = await searchParams
  const target = authReturn(next)
  return <main className="wrap inner"><Login demo={demoEnabled} google={googleEnabled} googleError={error === 'google'} loggedIn={(await currentUser())?.email || ''} next={target}/></main>
}
