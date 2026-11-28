import Home from '@/components/home'
import { publicSurvey, readState } from '@/lib/db'
import { previewMessage, readOnlyPreview } from '@/lib/runtime'
export const dynamic = 'force-dynamic'
export default async function Page() {
  return <Home notice={readOnlyPreview() ? previewMessage : undefined} surveys={(await readState()).surveys.filter(s => !s.unpublishedAt).map(publicSurvey)}/>
}
