import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Detail from '@/components/detail'
import { currentUser } from '@/lib/auth'
import { publicSurvey, readState } from '@/lib/db'
import { prizes } from '@/lib/domain'
import { publicOrigin } from '@/lib/share-meta'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ participate?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const survey = (await readState()).surveys.find(s => s.id === id && !s.unpublishedAt)
  if (!survey) return { title: '설문을 찾을 수 없습니다', robots: { index: false, follow: false } }
  const url = (await publicOrigin()) + '/surveys/' + id
  const description = survey.description + ' · ' + prizes[survey.prize].name + ' 추첨 ' + survey.winners + '명'
  return {
    title: survey.title, description, alternates: { canonical: url },
    openGraph: { title: survey.title, description, url, siteName: 'sulMoon', locale: 'ko_KR', type: 'website',
      images: [{ url: url + '/og', width: 1200, height: 630, alt: survey.title + ' 경품 안내' }] },
    twitter: { card: 'summary_large_image', title: survey.title, description, images: [url + '/og'] }
  }
}
export default async function SurveyPage({ params, searchParams }: Props) {
  const { id } = await params
  const [state, user, query] = await Promise.all([readState(), currentUser(), searchParams])
  const s = state.surveys.find(survey => survey.id === id && !survey.unpublishedAt)
  if (!s) notFound()
  return <main className="wrap inner">
    <Link className="back" href="/"><ArrowLeft size={16}/>설문 목록</Link>
    <Detail survey={publicSurvey(s)} user={!!user} entered={s.entries.find(e => e.user === user?.id)?.status || ''} opening={query.participate === '1'}/>
  </main>
}
