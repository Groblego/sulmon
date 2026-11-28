import type { Stored } from './db'
import type { Survey } from './domain'
import { quote } from './providers'

const rows: [string, string, Survey['category'], string, number, number, Survey['prize'], number][] = [
  ['campus-life', '대학생의 캠퍼스 생활 만족도 조사', '대학생', '수업, 동아리, 학교 시설까지. 여러분의 캠퍼스 생활은 어떤가요? 더 나은 학교생활을 위한 의견을 들려주세요.', 5, 7, 'coffee', 10],
  ['ai-habits', '생성형 AI 서비스 이용 실태 조사', 'IT·테크', '챗GPT부터 이미지 생성까지, 일상에서 AI를 얼마나 자주 사용하시나요? 여러분의 활용 경험을 들려주세요.', 4, 4, 'store', 5],
  ['delivery-habits', '배달 앱 이용 습관과 선호도 조사', '소비·생활', '어떤 기준으로 배달 앱을 선택하시나요? 주문 빈도와 메뉴 선택에 대한 간단한 설문입니다.', 3, 12, 'delivery', 3],
  ['weekend-culture', '나의 주말 문화생활은?', '문화·취미', '영화, 공연, 전시와 같은 문화생활을 어떻게 즐기는지 알려주세요.', 4, 16, 'coffee', 8],
  ['everyday-reuse', '일상 속 다회용품 사용 경험', '소비·생활', '텀블러나 장바구니를 사용할 때 느낀 편리함과 불편함을 궁금해합니다.', 3, 18, 'store', 6],
  ['study-tools', '대학생의 디지털 학습 도구 선호도', '대학생', '강의 노트부터 팀 프로젝트까지, 학습 도구를 선택하는 기준을 들려주세요.', 6, 21, 'delivery', 4],
  ['neighborhood', '우리 동네에 바라는 변화', '기타', '동네에서 자주 이용하는 공간과 개선되었으면 하는 점을 알려주세요.', 5, 25, 'coffee', 5],
]
export function demoSurveys(): Stored[] {
  const now = Date.now()
  return rows.map(([id, title, category, description, minutes, days, prize, winners], i) => ({
    id, title, category, description, minutes, prize, winners,
    created: new Date(now - i * 3600000).toISOString(),
    deadline: new Date(now + days * 86400000).toISOString(),
    mode: i === 1 ? 'external' : 'internal',
    url: i === 1 ? '/demo-external' : '',
    questions: i === 1 ? [] : [
      { id: 'rating', title: '현재 경험에 얼마나 만족하시나요?', type: 'radio', required: true, options: ['매우 만족', '만족', '보통', '불만족'] },
      { id: 'comment', title: '추가로 전하고 싶은 의견이 있나요?', type: 'long', required: false, options: [] }
    ],
    owner: 'demo-owner', order: { ...quote(prize, winners), status: '테스트 결제 완료' }, entries: [],
  }))
}
