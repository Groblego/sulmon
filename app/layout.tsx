import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, ClipboardList } from 'lucide-react'
import Brand from '@/components/brand'
import { currentUser } from '@/lib/auth'
import './globals.css'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { default: '설문모아 | 설문 참여 플랫폼', template: '%s | 설문모아' },
  description: '관심 있는 설문에 참여하고 경품 추첨에 응모하세요.',
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser()
  return <html lang="ko"><body>
    <header className="top"><div className="wrap top-inner">
      <Link href="/" aria-label="설문모아 홈"><Brand/></Link>
      <nav aria-label="주 메뉴">
        {user && <Link className="nav-link" href="/mine"><ClipboardList size={16}/>내 설문</Link>}
        {user && <Link className="nav-link account" href="/login">계정</Link>}
        <Link className="button primary top-action" href="/register"><Plus size={17}/>설문 등록</Link>
      </nav>
    </div></header>
    {children}
    <footer><div className="wrap footer-inner"><Brand/><span>© {new Date().getFullYear()} 설문모아</span></div></footer>
  </body></html>
}
