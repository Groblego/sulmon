import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth'
import { publicSurvey, readState } from '@/lib/db'
import Home from '@/components/home'
import RegisterDialog from '@/components/register-dialog'

export default async function RegisterPage() {
  const user = await currentUser()
  if (!user) redirect('/login?next=/register')
  const { surveys } = await readState()
  return <><Home surveys={surveys.map(publicSurvey)}/><RegisterDialog storageKey={'sulmon-draft-' + user.id}/></>
}
