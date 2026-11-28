import { NextRequest, NextResponse } from 'next/server'
import { currentUser, googleLogin, login, logout } from '@/lib/auth'
import { sendEmailCode, verifyEmailCode } from '@/lib/email-auth'
import { deleteItem, loadWorkspace, saveDraft } from '@/lib/survey-archive'
import { importGoogleForm } from '@/lib/google-forms'
import { generateQuestions } from '@/lib/survey-gpt'
import { quote } from '@/lib/providers'
import { completeTestCheckout, prepareCheckout, enter, manage, publish, unpublish } from '@/lib/service'
import { previewMessage, readOnlyPreview } from '@/lib/runtime'

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
    (origin && new URL(origin).host !== host && origin !== process.env.APP_URL && origin !== request.nextUrl.origin &&
      request.headers.get('sec-fetch-site') !== 'same-origin')) return NextResponse.json({ error: '요청 출처를 확인해 주세요.' }, { status: 403 })
  if (readOnlyPreview()) return NextResponse.json({ error: previewMessage }, { status: 503 })
  try {
    const input = await request.text()
    if (input.length > 350000) throw new Error('전송 용량이 너무 큽니다.')
    const body = JSON.parse(input)
    if (body.action === 'google-login') return NextResponse.json(await googleLogin(body.next))
    if (body.action === 'send-email-code') return NextResponse.json(await sendEmailCode(body.email))
    if (body.action === 'verify-email-code') return NextResponse.json(await verifyEmailCode(body.email, body.code))
    if (body.action === 'login') return NextResponse.json(await login(body))
    if (body.action === 'logout') {
      await logout()
      return NextResponse.json({})
    }
    const user = await currentUser()
    if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
    switch (body.action) {
      case 'import-google-form': return NextResponse.json(await importGoogleForm(body.url))
      case 'survey-workspace': return NextResponse.json(await loadWorkspace(user.id))
      case 'save-survey-draft': return NextResponse.json(await saveDraft(user.id, body.draft))
      case 'delete-survey-item': return NextResponse.json(await deleteItem(user.id, body.kind, body.id))
      case 'generate-survey-questions': return NextResponse.json(await generateQuestions(user.id, body.prompt, body.count, body.context))
      case 'quote': return NextResponse.json(quote(body.prize, body.quantity))
      case 'prepare-checkout': return NextResponse.json(await prepareCheckout(user, body.draft))
      case 'complete-test-checkout': return NextResponse.json(await completeTestCheckout(user, body.checkoutId, body.outcome))
      case 'publish': return NextResponse.json(await publish(user, body.draft, body.outcome))
      case 'unpublish': return NextResponse.json(await unpublish(user, body.id))
      case 'enter': return NextResponse.json(await enter(user, body.id, body.answers))
      case 'approve':
      case 'draw': return NextResponse.json(await manage(user, body.id, body.action, body.entryId))
      default: return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 400 })
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '요청에 실패했습니다.' }, { status: 400 })
  }
}
