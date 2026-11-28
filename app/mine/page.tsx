import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth'
import { readState } from '@/lib/db'
import Manage from '@/components/manage'

export default async function MinePage() {
  const user = await currentUser()
  if (!user) redirect('/login?next=/mine')
  const surveys = (await readState()).surveys.filter(s => s.owner === user.id).sort((a,b) => b.created.localeCompare(a.created))
  return <main className="wrap inner"><div className="page-heading"><h1>내 설문</h1><p>응답 결과와 결제·응모 현황을 확인하고 마감된 설문의 당첨자를 추첨하세요.</p></div><Manage surveys={surveys}/></main>
}
