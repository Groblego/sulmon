'use client'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="wrap inner">
    <section className="panel">
      <h1>페이지를 불러오지 못했어요</h1>
      <p>잠시 뒤 다시 시도해 주세요. 배포 설정을 확인 중이라면 /api/health에서 데이터베이스 상태를 확인할 수 있습니다.</p>
      <button className="button primary" onClick={reset}>다시 시도</button>
    </section>
  </main>
}
