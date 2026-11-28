import Home from '@/components/home'
import { publicSurvey, readState } from '@/lib/db'
export const dynamic = 'force-dynamic'
export default async function Page() {
  return <Home surveys={(await readState()).surveys.map(publicSurvey)}/>
}
