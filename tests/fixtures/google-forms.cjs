const fetchOriginal = globalThis.fetch
const formUrl = 'https://docs.google.com/forms/d/e/test-form/viewform'
const accountFormUrl = 'https://docs.google.com/forms/u/0/d/e/test-form/viewform'

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.href === 'https://forms.gle/test-form') {
    return Promise.resolve(new Response(null, { status: 302, headers: { Location: formUrl } }))
  }
  if (url.href === 'https://forms.gle/redirect-chain') {
    return Promise.resolve(new Response(null, { status: 302, headers: { Location: '/account-form?usp=sf_link' } }))
  }
  if (url.href === 'https://forms.gle/account-form') {
    return Promise.resolve(new Response(null, { status: 307, headers: { Location: accountFormUrl + '?usp=sf_link' } }))
  }
  if (url.href === 'https://forms.gle/loop') {
    return Promise.resolve(new Response(null, { status: 302, headers: { Location: '/loop' } }))
  }
  if (url.href === 'https://forms.gle/invalid-redirect') {
    return Promise.resolve(new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/' } }))
  }
  if (url.href === 'https://forms.gle/blocked-link') {
    return Promise.reject(new Error('Proxy connection refused'))
  }
  if (url.href === formUrl || url.href === accountFormUrl || url.pathname === '/forms/d/e/unsupported-form/viewform') {
    const items = [
      [10, '이용 경험을 알려주세요', '최근 일주일을 기준으로 응답해 주세요.', 0, [[100, null, 1]]],
      [11, '어떤 기능을 쓰나요?', null, 4, [[101, [['검색'], ['공유'], ['', null, null, null, 1]], 1]]],
      [12, '추가 의견', null, 1, [[102, null, 0]]],
      [13, '이용 빈도', null, 3, [[103, [['매일'], ['가끔']], 0]]],
      [14, '평가 안내', '지난 한 주를 기준으로 답해 주세요.', 8, null],
      [15, '추천 의향', null, 5, [[105, [['1'], ['2'], ['3'], ['4'], ['5']], 0, ['낮음', '높음']]]],
    ]
    if (url.href !== formUrl && url.href !== accountFormUrl) items[1][3] = 7
    const data = [null, ['가져온 설문 설명', items, null, null, null, null, null, null, 'Google Forms 가져오기 테스트']]
    return Promise.resolve(new Response(
      '<script>var FB_PUBLIC_LOAD_DATA_ = ' + JSON.stringify(data) + ';</script>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    ))
  }
  return fetchOriginal(input, init)
}
