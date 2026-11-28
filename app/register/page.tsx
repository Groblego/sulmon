import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { currentUser } from '@/lib/auth'
import Register from '@/components/register'

export default async function RegisterPage() {
  const user = await currentUser()
  if (!user) redirect('/login?next=/register')
  return <main className="wrap inner survey-studio">
    <Link className="back" href="/"><ArrowLeft size={16}/>설문 목록</Link>
    <div className="page-heading"><h1>설문 등록</h1><p>기본 정보와 자료를 추가하고, 참여자가 보게 될 문항을 미리 확인하세요.</p></div>
    <Register storageKey={'sulmon-draft-' + user.id}/>
  </main>
}
