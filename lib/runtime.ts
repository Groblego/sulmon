import 'server-only'

export function readOnlyPreview() {
  return process.env.VERCEL === '1' && !process.env.DATABASE_URL
}

export const previewMessage = '둘러보기 모드입니다. Supabase 연결 후 로그인, 설문 등록, 응모를 사용할 수 있습니다.'
