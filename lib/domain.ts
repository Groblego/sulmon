import type { Attachment } from './attachment-types'

export const categories = ['대학생', 'IT·테크', '소비·생활', '문화·취미', '기타'] as const
export const prizes = {
  coffee: { name: '스타벅스 아이스 아메리카노', unit: 5000, kind: 'coffee', label: '커피 쿠폰' },
  store: { name: '편의점 모바일 상품권', unit: 5000, kind: 'store', label: '편의점 상품권' },
  delivery: { name: '배달 모바일 상품권', unit: 10000, kind: 'delivery', label: '배달 상품권' },
} as const
export type Prize = keyof typeof prizes
export type Question = { id: string; title: string; description?: string; type: 'short' | 'long' | 'radio' | 'check' | 'dropdown' | 'info'; required: boolean; options: string[]; allowOther?: boolean; importIssue?: string }
export function isSingleChoice(type: Question['type'] | undefined): type is 'radio' | 'dropdown' {
  return type === 'radio' || type === 'dropdown'
}

export function hasChoices(type: Question['type'] | undefined): type is 'radio' | 'check' | 'dropdown' {
  return type === 'check' || isSingleChoice(type)
}

export type Draft = {
  id: string; title: string; category: typeof categories[number]; description: string; minutes: number;
  attachments?: Attachment[];
  deadline: string; mode: 'internal' | 'external'; url: string; questions: Question[]; prize: Prize; winners: number
}
export type Survey = Draft & { created: string }
export type Answer = string | string[] | { other: string; choices: string[] }
export type Answers = Record<string, Answer>
export type Quote = { unit: number; quantity: number; rate: number; subtotal: number; fee: number; total: number }
export const won = (n: number) => n.toLocaleString('ko-KR') + '원'
export const isClosed = (s: Survey) => Date.parse(s.deadline) <= Date.now()
export const dateLabel = (value: string) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric'
}).format(new Date(value))
export const daysLeft = (deadline: string) => {
  const days = Math.ceil((Date.parse(deadline) - Date.now()) / 86400000)
  return days > 0 ? 'D-' + days : '마감'
}
