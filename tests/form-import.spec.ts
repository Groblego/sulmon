import { expect, test } from '@playwright/test'
import { parseFormUrl, parseGoogleForm, parsePastedQuestions } from '../lib/form-import'

test('Google 공개 폼 데이터에서 지원 문항을 변환한다', () => {
  const form = ['폼 설명', [
    [0, '한 줄 의견', null, 0, [[10, null, 1]]],
    [1, '자세한 의견', null, 1, [[11, null, 0]]],
    [2, '단일 선택', null, 2, [[12, [['하나'], ['둘']], 1]]],
    [3, '드롭다운', null, 3, [[13, [['하나'], ['둘']], 0]]],
    [4, '복수 선택', null, 4, [[14, [['하나'], ['둘']], 0]]],
    [5, '첨부 파일', null, 13, [[15, null, 0]]]
  ], null, null, null, null, null, null, '테스트 폼']
  const result = parseGoogleForm('<script>var FB_PUBLIC_LOAD_DATA_ = ' + JSON.stringify([null, form]) + ';</script>')
  expect(result.title).toBe('테스트 폼')
  expect(result.description).toBe('폼 설명')
  expect(result.questions.map(question => question.type)).toEqual(['short', 'long', 'radio', 'radio', 'check'])
  expect(result.questions[2]).toEqual({ title: '단일 선택', type: 'radio', required: true, options: ['하나', '둘'] })
  expect(result.skipped).toBe(1)
  expect(() => parseGoogleForm('<html>로그인</html>')).toThrow('공개 응답용')
})

test('Google 공유 주소만 허용하고 붙여넣기 오류를 알려준다', () => {
  expect(parseFormUrl('https://forms.gle/example?tracking=1').href).toBe('https://forms.gle/example')
  expect(parseFormUrl('https://docs.google.com/forms/d/Abc/edit#settings').pathname).toBe('/forms/d/Abc/viewform')
  for (const url of ['https://127.0.0.1/forms/d/x/viewform', 'https://docs.google.com.evil.test/forms/d/x/viewform',
    'https://docs.google.com:444/forms/d/x/viewform', 'https://user@forms.gle/example', 'http://forms.gle/example',
    'https://docs.google.com/redirect', 'https://form.naver.com/response/example']) {
    expect(() => parseFormUrl(url)).toThrow()
  }
  expect(parsePastedQuestions('[장문형] 의견')).toEqual([{ title: '의견', type: 'long', required: false, options: [] }])
  expect(() => parsePastedQuestions('[객관식] 경품\n- 커피\n- 커피')).toThrow('1번째')
})
