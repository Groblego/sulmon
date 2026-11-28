import 'server-only'
import { prizes, type Prize, type Quote } from './domain'

const feeRate = 0.10
export function quote(prize: Prize, quantity: number): Quote {
  if (!Object.hasOwn(prizes, prize) || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    throw new Error('상품과 당첨 인원을 확인해 주세요.')
  }
  const unit = prizes[prize].unit
  const subtotal = unit * quantity
  const fee = Math.round(subtotal * feeRate)
  return { unit, quantity, rate: feeRate, subtotal, fee, total: subtotal + fee }
}

// Real adapters must verify payment receipts and persist provider idempotency keys.
export const paymentProvider = {
  async confirm(outcome: string) {
    if (outcome !== 'success') throw new Error(outcome === 'cancel' ? '테스트 결제가 취소되었습니다.' : '테스트 결제에 실패했습니다. 다시 시도해 주세요.')
  }
}

export const deliveryProvider = {
  async send() { return '테스트 발송 완료' as const }
}
