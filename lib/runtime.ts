import 'server-only'

export function readOnlyPreview() {
  return process.env.VERCEL === '1' && !process.env.DATABASE_URL
}

export const previewMessage = '둘러보기 모드입니다. 서버 설정이 완료되면 로그인, 설문 등록, 응모를 사용할 수 있습니다.'

export function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim() &&
    (process.env.EMAIL_AUTH_SECRET?.length ?? 0) >= 32)
}
