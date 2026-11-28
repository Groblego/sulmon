'use client'
import { useState } from 'react'
import { Search, ChevronDown, ArrowDownUp, X } from 'lucide-react'
import { categories, type Survey } from '@/lib/domain'
import SurveyCard from './card'

export default function Home({ surveys, notice }: { surveys: Survey[]; notice?: string }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('전체')
  const [sort, setSort] = useState('latest')
  const needle = query.trim().toLocaleLowerCase()
  const results = surveys.filter(s => (category === '전체' || s.category === category) &&
    (s.title + ' ' + s.description).toLocaleLowerCase().includes(needle)).sort((a, b) => sort === 'latest'
    ? Date.parse(b.created) - Date.parse(a.created)
    : Number(Date.parse(a.deadline) <= Date.now()) - Number(Date.parse(b.deadline) <= Date.now()) || Date.parse(a.deadline) - Date.parse(b.deadline))
  return <main className="home">
    <section className="hero">
      <div className="wrap hero-content">
        <div className="lunar-art" aria-hidden="true"/>
        <h1>설문에 참여하고, <em>혜택을 받으세요.</em></h1>
        <p>관심 있는 주제에 의견을 남기고, 경품 추첨에 응모해 보세요.</p>
        <label className="search"><Search size={21}/><input type="search" placeholder="어떤 설문을 찾고 계신가요?" aria-label="설문 검색" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="quiet" aria-label="검색어 지우기" onClick={() => setQuery('')}><X size={16}/></button>}</label>
      </div>
    </section>
    <section className="wrap catalog" aria-label="공개 설문">
      {notice && <p className="notice" style={{ marginBottom: 14 }}>{notice}</p>}
      <div className="filters" aria-label="설문 카테고리">{['전체', ...categories].map(c => <button key={c} className={category === c ? 'active' : ''} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}</div>
      <div className="list-bar"><h2>전체 <span>{results.length}</span>개의 설문</h2><label className="sort"><ArrowDownUp size={15}/><select aria-label="정렬" value={sort} onChange={e => setSort(e.target.value)}><option value="latest">최신 등록순</option><option value="deadline">마감 임박순</option></select><ChevronDown size={14}/></label></div>
      <div className="survey-list">{results.map(s => <SurveyCard key={s.id} survey={s}/>)}
        {!results.length && <div className="empty"><Search size={30}/><h3>검색 결과가 없어요</h3><p>다른 검색어나 카테고리를 선택해 보세요.</p><button className="button outline" onClick={() => {setQuery('');setCategory('전체')}}>필터 초기화</button></div>}
      </div>
    </section>
  </main>
}
