import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

async function signIn(page: Page, role: '등록자' | '참여자', next = '/') {
  await page.goto('/login?next=' + encodeURIComponent(next))
  await page.getByRole('button', { name: role + ' 데모로 로그인' }).click()
  await page.waitForURL(url => url.pathname + url.search === next)
}
function kst(date: Date) {
  return new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 16)
}
const post = (page: Page, data: Record<string, unknown>) => page.request.post('/api/service', { data })

test('공개 목록, 검색, 모바일 배치와 두 공유 카드', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('.survey-card')).toHaveCount(7)
  await page.getByRole('button', { name: 'IT·테크', exact: true }).click()
  await expect(page.locator('.survey-card')).toHaveCount(1)
  await page.getByRole('button', { name: '전체' }).click()
  await page.getByRole('searchbox').fill('캠퍼스')
  await expect(page.locator('.survey-card')).toHaveCount(1)
  await page.getByRole('button', { name: '검색어 지우기' }).click()
  await page.getByLabel('설문 방식').selectOption('external')
  await expect(page.locator('.survey-card')).toHaveCount(0)
  await page.getByLabel('설문 방식').selectOption('internal')
  await expect(page.locator('.survey-card')).toHaveCount(7)
  await page.getByLabel('소요 시간').selectOption('medium')
  await expect(page.locator('.survey-card')).toHaveCount(1)
  await page.getByLabel('소요 시간').selectOption('long')
  await expect(page.locator('.survey-card')).toHaveCount(0)
  await page.getByRole('button', { name: '필터 초기화' }).click()
  await page.getByLabel('정렬').selectOption('deadline')
  await expect(page.locator('.survey-card').first()).toContainText('생성형 AI')
  await page.setViewportSize({ width: 390, height: 844 })
  const first = page.locator('.survey-card').first()
  const info = (await first.locator('.survey-body').boundingBox())!
  const prize = (await first.locator('.prize-area').boundingBox())!
  expect(prize.y).toBeGreaterThan(info.y + info.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  for (const [id, title] of [['campus-life','대학생의 캠퍼스 생활 만족도 조사'],['ai-habits','생성형 AI 서비스 이용 실태 조사']]) {
    const result = await request.get('/surveys/' + id, { headers: { 'User-Agent': 'KAKAOTALK' } })
    const html = await result.text()
    expect(html).toContain('property="og:title" content="' + title)
    expect(html).toContain('property="og:image" content="http://localhost:3100/surveys/' + id + '/og"')
    const image = await request.get('/surveys/' + id + '/og')
    expect(image.ok()).toBeTruthy()
    expect(image.headers()['content-type']).toBe('image/png')
    expect((await image.body()).subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a')
  }
  expect((await request.get('/surveys/unknown/og')).status()).toBe(404)
})

test('모바일 직접 설문 등록, 결제 실패·취소·재시도, 응답 및 CSV 권한', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '등록자', '/register')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '설문 등록', exact: true })).toBeVisible()
  await page.getByLabel('첨부 파일').setInputFiles({ name: '참고.txt', mimeType: 'text/plain', buffer: Buffer.from('참고 자료입니다.') })
  const attachment = page.getByRole('link', { name: '참고.txt 다운로드' })
  await expect(attachment).toBeVisible()
  const attachmentUrl = (await attachment.getAttribute('href'))!
  const anonymous = await browser.newContext({ baseURL: 'http://localhost:3100' })
  expect((await anonymous.request.get(attachmentUrl)).status()).toBe(404)
  await page.getByLabel('설문 제목').fill('직접 작성 테스트')
  await page.getByLabel('설문 설명').fill('브라우저에서 등록합니다.')
  await page.getByLabel('마감 일시 (한국 표준시)').fill(kst(new Date(Date.now() + 3600000)))
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('button', { name: '문항 추가' }).click()
  await page.getByLabel('질문').fill('의견을 들려주세요')
  await page.getByRole('button', { name: '응답 화면 미리보기' }).click()
  await expect(page.getByRole('heading', {name:'응답 화면 미리보기'})).toBeVisible()
  await page.getByRole('button', { name: '이전' }).click()
  await expect(page.getByLabel('설문 제목')).toHaveValue('직접 작성 테스트')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: '다음' }).click()
  await expect(page.getByLabel('질문')).toHaveValue('의견을 들려주세요')
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await expect(page.getByText('55,000원')).toBeVisible()
  await page.getByRole('button', { name: '결제 실패 테스트' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('실패')
  await page.getByRole('button', { name: '결제 취소' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('취소')
  await page.getByRole('button', { name: '테스트 결제 및 게시' }).click()
  await page.waitForURL('**/surveys/*')
  const publicAttachment = await anonymous.request.get(attachmentUrl)
  expect(publicAttachment.status()).toBe(200)
  expect(await publicAttachment.text()).toBe('참고 자료입니다.')
  expect(publicAttachment.headers()['content-disposition']).toMatch(/^attachment/)
  await anonymous.close()
  const path = new URL(page.url()).pathname
  const id = path.split('/').at(-1)
  const guest = await browser.newPage({ baseURL: 'http://localhost:3100', userAgent: 'Mozilla/5.0 Instagram 400.0' })
  await guest.goto(path)
  await expect(guest.getByText('인앱 브라우저에서 열렸어요.')).toBeVisible()
  await guest.getByRole('link', { name: '참여하기' }).click()
  await guest.getByRole('button', { name: '참여자 데모로 로그인' }).click()
  await expect(guest).toHaveURL(new RegExp(path + '\\?participate=1'))
  await guest.getByPlaceholder('응답을 입력하세요').fill('테스트 응답')
  await guest.getByRole('button', { name: '응답 제출 및 응모' }).click()
  await expect(guest.getByText('추첨 응모가 완료됐어요')).toBeVisible()
  expect((await post(guest, { action: 'enter', id, answers: {} })).status()).toBe(400)
  expect((await guest.request.get('/mine/' + id + '/csv')).status()).toBe(404)
  const csv = await page.request.get('/mine/' + id + '/csv')
  expect(csv.ok()).toBeTruthy()
  expect(await csv.text()).toContain('테스트 응답')
  await guest.close()
})

test('Google Forms 가져오기, 필수 응답 검증, 결제 중복 방지 및 마감 추첨', async ({ page, browser }) => {
  const googleUrl = 'https://forms.gle/test-form'
  expect((await post(page, { action: 'import-google-form', url: googleUrl })).status()).toBe(401)
  await signIn(page, '등록자', '/register')
  await page.getByLabel('Google Forms 응답 링크').fill('https://example.com')
  await page.getByRole('button', { name: 'Google Forms 가져오기' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('응답용 Google Forms 링크')
  expect((await post(page, { action: 'import-google-form', url: 'https://forms.gle/invalid-redirect' })).status()).toBe(400)
  await page.getByLabel('Google Forms 응답 링크').fill(googleUrl)
  await page.getByRole('button', { name: 'Google Forms 가져오기' }).click()
  await expect(page.getByLabel('설문 제목')).toHaveValue('Google Forms 가져오기 테스트')
  await expect(page.getByLabel('설문 설명')).toHaveValue('가져온 설문 설명')
  await page.getByLabel('마감 일시 (한국 표준시)').fill(kst(new Date(Date.now() + 3600000)))
  await page.getByRole('button', { name: '다음' }).click()
  await expect(page.getByLabel('질문').first()).toHaveValue('이용 경험을 알려주세요')
  await expect(page.getByLabel('필수 응답').nth(1)).toBeChecked()
  await expect(page.getByLabel('필수 응답').nth(2)).not.toBeChecked()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('button', { name: '다음' }).click()
  await page.getByRole('button', { name: '테스트 결제 및 게시' }).click()
  await page.waitForURL('**/surveys/*')

  const guest = await browser.newPage({ baseURL: 'http://localhost:3100', userAgent: 'Mozilla/5.0 KAKAOTALK' })
  await signIn(guest, '참여자', new URL(page.url()).pathname)
  const importedId = new URL(page.url()).pathname.split('/').pop()
  expect((await post(guest, { action: 'enter', id: importedId, answers: {} })).status()).toBe(400)
  await guest.getByRole('button', { name: '참여하기' }).click()
  await expect(guest.getByRole('link', { name: '원본 설문 열기' })).toHaveCount(0)
  await expect(guest.getByText('최근 일주일을 기준으로 응답해 주세요.')).toBeVisible()
  await guest.getByLabel(/이용 경험을 알려주세요/).fill('매일 사용합니다.')
  await guest.getByRole('button', { name: '응답 제출 및 응모' }).click()
  await expect(guest.locator('#participation').getByRole('alert')).toContainText('어떤 기능을 쓰나요?')
  await guest.getByRole('checkbox', { name: '검색' }).check()
  await guest.getByRole('button', { name: '응답 제출 및 응모' }).click()
  await expect(guest.getByText('추첨 응모가 완료됐어요')).toBeVisible()
  expect((await post(guest, { action: 'enter', id: importedId, answers: {} })).status()).toBe(400)

  const deadline = Date.now() + 8000
  const id = randomUUID()
  const payload = { action: 'publish', outcome: 'success', draft: {
    id, title: '추첨 테스트', description: '마감 테스트', category: '기타', minutes: 1,
    mode: 'internal', url: '', deadline: new Date(deadline).toISOString(), prize: 'coffee', winners: 10,
    questions: [{ id: 'answer', title: '응답', type: 'short', required: true, options: [] }]
  }}
  expect((await post(page, { ...payload, draft: { ...payload.draft, id: randomUUID(), mode: 'external', url: googleUrl } })).status()).toBe(400)
  const published = await Promise.all([post(page, payload), post(page, payload)])
  expect(await Promise.all(published.map(r => r.json()))).toEqual([{id}, {id}])
  const entered = await post(guest, { action: 'enter', id, answers: { answer: '완료' } })
  expect(entered.ok()).toBeTruthy()
  expect((await post(page, { action: 'draw', id })).status()).toBe(400)
  await page.goto('/mine')
  const drawPanel = page.locator('details').filter({hasText:'추첨 테스트'})
  await expect(drawPanel).toHaveCount(1)
  await drawPanel.locator('summary').click()
  await expect(drawPanel.getByText('승인', {exact:true})).toBeVisible()
  await new Promise(resolve => setTimeout(resolve, Math.max(0, deadline - Date.now() + 250)))
  await guest.goto('/surveys/' + id)
  await expect(guest.getByRole('button', {name:'모집 마감'})).toBeDisabled()
  expect((await post(guest, {action:'enter', id})).status()).toBe(400)
  expect((await post(guest, {action:'draw', id})).status()).toBe(400)
  await page.reload()
  await drawPanel.locator('summary').click()
  await drawPanel.getByRole('button', {name:'당첨자 추첨'}).click()
  await expect(drawPanel.getByText('당첨 1명 / 설정 10명 · 테스트 발송 완료')).toBeVisible()
  const repeated = await (await post(page, { action:'draw', id })).json()
  expect(repeated.winners).toHaveLength(1)
  expect(repeated.delivery).toBe('테스트 발송 완료')
  await guest.setViewportSize({width: 320, height: 720})
  await guest.getByRole('link', {name:'내 응모함', exact:true}).click()
  const drawnEntry = guest.getByRole('listitem').filter({hasText:'추첨 테스트'})
  await expect(drawnEntry.getByText('당첨', {exact:true})).toBeVisible()
  await expect(drawnEntry.getByText('추첨일')).toBeVisible()
  await guest.getByRole('link', { name: '내 경품함' }).click()
  const prize = guest.getByRole('listitem').filter({ hasText: '추첨 테스트' })
  await expect(prize.getByRole('heading', { name: '스타벅스 아이스 아메리카노' })).toBeVisible()
  await expect(prize.getByText('테스트 발송 완료')).toBeVisible()
  await page.goto('/prizes')
  await expect(page.getByText('아직 당첨된 경품이 없어요')).toBeVisible()
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await guest.close()
})

test('GPT 제안 적용, 임시 설문 복원 및 계정별 보관함', async ({ page, browser }) => {
  await signIn(page, '등록자', '/register')
  await page.getByRole('button', { name: 'GPT 설문 도우미' }).click()
  const assistant = page.getByRole('complementary', { name: 'GPT 설문 도우미' })
  await assistant.getByLabel('문항 수').fill('1')
  await assistant.getByLabel('문항 초안').fill('카페 방문 만족도')
  await page.route('**/api/service', async route => {
    const body = route.request().postDataJSON()
    if (body.action !== 'generate-survey-questions') return route.continue()
    expect(body).toMatchObject({ prompt: '카페 방문 만족도', count: 1 })
    await route.fulfill({ json: {
      id: randomUUID(), updated: new Date().toISOString(),
      data: { prompt: body.prompt, count: 1, questions: [
        { title: '카페 방문에 얼마나 만족하셨나요?', type: 'radio', required: true, options: ['만족', '불만족'] },
      ] },
    } })
  })
  await assistant.getByRole('button', { name: 'GPT로 문항 만들기' }).click()
  await expect(assistant.getByText('카페 방문에 얼마나 만족하셨나요?')).toBeVisible()
  await assistant.getByRole('button', { name: '설문에 추가' }).click()
  await page.getByLabel('설문 제목').fill('카페 설문 초안')
  await page.getByLabel('설문 설명').fill('카페 경험을 묻습니다.')
  await page.getByLabel('마감 일시 (한국 표준시)').fill(kst(new Date(Date.now() + 3600000)))
  await page.getByRole('button', { name: '다음' }).click()
  await expect(page.getByLabel('질문', { exact: true })).toHaveValue('카페 방문에 얼마나 만족하셨나요?')
  await expect(page.getByLabel('보기 1', { exact: true })).toHaveValue('만족')
  await assistant.getByRole('button', { name: '보관함' }).click()
  await assistant.getByRole('button', { name: '현재 설문 저장' }).click()
  await expect(assistant.getByRole('status')).toContainText('현재 설문을 보관함에 저장했습니다.')

  const restored = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await signIn(restored, '등록자', '/register')
    await restored.getByRole('button', { name: 'GPT 설문 도우미' }).click()
    await restored.getByRole('button', { name: '보관함' }).click()
    await restored.getByRole('button', { name: '카페 설문 초안', exact: true }).click()
    await expect(restored.getByLabel('설문 제목')).toHaveValue('카페 설문 초안')
  } finally {
    await restored.close()
  }
  const guest = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await signIn(guest, '참여자', '/register')
    const response = await post(guest, { action: 'survey-workspace' })
    expect(response.ok()).toBeTruthy()
    expect(await response.json()).toEqual({ drafts: [], prompts: [] })
  } finally {
    await guest.close()
  }
})

test('게시자 전용 설문 결과에서 복수 선택 비율과 미응답을 집계한다', async ({ page, browser }) => {
  const id = randomUUID()
  const resultsPath = '/mine/' + id + '/results'
  const guest = await browser.newPage({ baseURL: 'http://localhost:3100' })
  try {
    await signIn(page, '등록자', '/mine')
    const published = await post(page, { action: 'publish', outcome: 'success', draft: {
      id, title: '응답 결과 테스트', description: '문항별 결과를 확인합니다.', category: '기타',
      minutes: 1, deadline: new Date(Date.now() + 3600000).toISOString(), mode: 'internal',
      url: '', prize: 'coffee', winners: 1, questions: [
        { id: 'choice', title: '좋아하는 메뉴는?', type: 'radio', required: false, options: ['커피', '차'] },
        { id: 'multiple', title: '방문하는 이유는?', type: 'check', required: false, options: ['공부', '휴식'] },
        { id: 'text', title: '개선 의견이 있나요?', type: 'long', required: false, options: [] },
      ],
    } })
    expect(published.ok()).toBeTruthy()
    await page.goto('/mine')
    const owned = page.locator('details').filter({ hasText: '응답 결과 테스트' })
    await owned.locator('summary').click()
    await owned.getByRole('link', { name: '결과 보기' }).click()
    await expect(page).toHaveURL(resultsPath)
    await expect(page.getByText('아직 제출된 응답이 없습니다.')).toBeVisible()

    await guest.goto(resultsPath)
    await expect(guest).toHaveURL('/login?next=' + encodeURIComponent(resultsPath))
    await signIn(guest, '참여자', resultsPath)
    await expect(guest.getByRole('heading', { name: '설문 결과' })).toHaveCount(0)
    expect((await guest.request.get(resultsPath)).status()).toBe(404)

    expect((await post(page, { action: 'enter', id, answers: { choice: '커피', multiple: ['공부', '휴식'], text: '좌석을 늘려 주세요.' } })).ok()).toBeTruthy()
    expect((await post(guest, { action: 'enter', id, answers: { multiple: ['휴식'] } })).ok()).toBeTruthy()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    const choice = page.getByRole('region', { name: /좋아하는 메뉴는/ })
    await expect(choice.getByText('응답 1명 · 미응답 1명')).toBeVisible()
    await expect(choice.getByRole('listitem').filter({ hasText: '커피' })).toContainText('1명 · 100%')
    const multiple = page.getByRole('region', { name: /방문하는 이유는/ })
    await expect(multiple.getByRole('listitem').filter({ hasText: '공부' })).toContainText('1명 · 50%')
    await expect(multiple.getByRole('listitem').filter({ hasText: '휴식' })).toContainText('2명 · 100%')
    await page.getByText('주관식 응답 1개 보기').click()
    await expect(page.getByText('좌석을 늘려 주세요.')).toBeVisible()
    await expect(page.getByText('owner@example.test')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  } finally {
    await guest.close()
  }
})
