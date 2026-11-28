# sulMoon 배포 및 Supabase 연결 (Windows PowerShell)

## 1. 코드 받기와 로컬 실행

Node.js 22 이상과 Git을 설치하고 PowerShell을 엽니다. 아래 명령은 새 폴더에서 실행합니다.

```powershell
git clone https://github.com/Groblego/sulmon.git
Set-Location sulmon
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

이미 내려받은 저장소에서는 기존 변경을 확인한 뒤 `git pull --ff-only origin main`을 실행하세요. `.env.local`이 있으면 복사 명령은 건너뜁니다. 다른 PowerShell 창에서 상태를 확인합니다.

```powershell
Invoke-RestMethod 'http://localhost:3000/api/health'
```

처음에는 `mode = local`입니다. Vercel에서 DB 주소가 비어 있을 때는 `mode = preview`로 공개 예시 설문만 표시됩니다.

## 2. Supabase 준비

1. Supabase에서 프로젝트를 만듭니다. **Project Settings → API Keys**에서 프로젝트 URL과 publishable key를 확인합니다.
2. **Connect → Transaction pooler**에서 Vercel 서버리스용 Postgres URI를 복사합니다. 비밀번호의 예약 문자는 URL 인코딩합니다. TLS 검증을 사용하려면 URI에 `?sslmode=verify-full`을 붙입니다. URI에 다른 쿼리 파라미터가 있으면 `&sslmode=verify-full`을 쓰고, sslmode가 이미 있다면 해당 값을 바꿉니다.
3. **Authentication → Sign In / Providers**에서 Email 제공업체는 끄고 Google을 설정합니다. 서버가 최초로 접속할 때 `sulmon_private` 스키마와 테이블을 생성하므로 처음 사용하는 DB 계정에는 생성 권한이 필요합니다.
4. PowerShell에서 로컬 환경 파일을 엽니다.

```powershell
notepad.exe .env.local
```

아래 형식으로 프로젝트의 실제 값으로 채웁니다. `SEED_DEMO=true`는 비어 있는 DB를 최초 초기화할 때만 예시 7개를 넣습니다. 실제 가입 정보와 응답은 Supabase DB에 저장됩니다. Postgres 연결 문자열과 비밀번호는 Git에 올리지 마세요.

```dotenv
APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
DATABASE_URL=YOUR_TRANSACTION_POOLER_URI
SEED_DEMO=true
ENABLE_GOOGLE_LOGIN=false
```

개발 서버를 Ctrl+C로 종료한 다음 `npm.cmd run dev`를 실행하고 상태 API를 다시 확인합니다. `mode = postgres`, `database = True`, `auth = True`가 나오면 DB 읽기와 인증 설정 감지가 된 것입니다. 아래 Google 제공업체 설정을 마친 뒤 실제 Google 계정으로 인증을 확인하세요.

## 3. Google 로그인 연결

브라우저는 SulMoon → Supabase Auth → Google → Supabase → SulMoon 순서로 이동합니다. 마지막에 앱의 콜백이 인증 코드를 세션으로 교환하고 참여하려던 설문으로 돌아갑니다. 로그인만 사용하므로 Drive, Forms, People API 활성화나 API 키 발급은 필요하지 않습니다.

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview)에서 프로젝트를 선택합니다. **Branding**에서 앱 이름과 연락 이메일을 넣고, 일반 Gmail 계정도 사용한다면 **Audience → External**을 선택합니다. 테스트 단계에서는 **Test users**에 로그인할 Google 계정을 추가합니다. **Data Access**는 기본 로그인 범위인 OpenID, 이메일, 프로필을 사용합니다.
2. **Clients → Create client → Web application**에서 OAuth 클라이언트를 생성합니다. **Authorized redirect URIs**에 Supabase의 Google 제공업체 화면에서 복사한 주소를 붙여 넣습니다. 기본 프로젝트 도메인은 `https://PROJECT_REF.supabase.co/auth/v1/callback`입니다. 이 서버 연결에는 **Authorized JavaScript origins** 추가가 필요하지 않습니다.
3. **Supabase → Authentication → Sign In / Providers → Google**에서 제공업체를 켜고 앞 단계의 Client ID와 Client Secret을 저장합니다. Client Secret은 Supabase에만 보관합니다.
4. 같은 Supabase 프로젝트의 **Authentication → URL Configuration**에서 **Site URL**을 `https://sulmoon.vercel.app`으로 설정합니다. **Redirect URLs**에는 `https://sulmoon.vercel.app/auth/callback`을 추가하고, 로컬 테스트용으로 `http://localhost:3000/auth/callback`도 추가합니다.
5. Vercel의 Production에는 `APP_URL=https://sulmoon.vercel.app`을 사용합니다. 로컬의 `.env.local`에는 `APP_URL=http://localhost:3000`을 사용합니다. 두 환경에서 Supabase URL 및 publishable key를 설정한 뒤 `ENABLE_GOOGLE_LOGIN=true`를 추가합니다. Vercel에서는 `DATABASE_URL`도 있어야 로그인 기능이 활성화됩니다.
6. 로컬 서버를 재시작하거나 Vercel을 재배포합니다. 로그아웃한 상태에서 설문의 **참여하기 → Google로 계속하기**를 누르고 Google 승인 후 같은 설문으로 돌아오는지 확인합니다. 카카오톡·인스타그램에서는 **로그인 주소 복사**를 눌러 Safari나 Chrome에서 시작할 수 있습니다.

| 증상 | 확인할 곳 |
| --- | --- |
| Google `redirect_uri_mismatch` | Google OAuth 클라이언트에 Supabase의 `/auth/v1/callback`이 정확히 등록됐는지 확인 |
| Google `access_denied` | Google 프로젝트가 테스트 상태라면 Audience의 Test users와 실제 선택 계정을 확인 |
| 승인 후 다른 주소로 이동 | Supabase Redirect URLs와 Vercel Production의 `APP_URL`을 확인 |
| 로그인 버튼이 안 보임 | Production 변수와 재배포 여부를 확인하고 `/api/health`의 `google` 값을 확인 |

## 4. 기존 Vercel 프로젝트에 환경 변수 등록과 재배포

PowerShell에서 CLI에 로그인하고, 목록에서 기존 설문 사이트 프로젝트를 선택합니다.

```powershell
npx.cmd vercel@latest login
npx.cmd vercel@latest link
npx.cmd vercel@latest env ls
```

Vercel 대시보드 **Settings → Environment Variables**에서 값을 등록해도 됩니다. PowerShell로 등록하려면 아래 명령을 한 줄씩 실행해 물어볼 때 값만 붙여 넣으세요. 이미 있는 이름을 수정해야 하면 대시보드에서 편집하세요. Vercel용 `APP_URL`은 `https://sulmoon.vercel.app`입니다.

```powershell
npx.cmd vercel@latest env add APP_URL production
npx.cmd vercel@latest env add NEXT_PUBLIC_SUPABASE_URL production
npx.cmd vercel@latest env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
npx.cmd vercel@latest env add DATABASE_URL production
# 처음 만든 DB에 예시 7개를 원할 때만 실행하고 true 입력
npx.cmd vercel@latest env add SEED_DEMO production
# Google 제공업체 설정을 마친 뒤 실행하고 true 입력
npx.cmd vercel@latest env add ENABLE_GOOGLE_LOGIN production
```

대시보드 **Deployments**에서 최신 커밋을 다시 배포하거나 다음 명령을 실행합니다.

```powershell
npx.cmd vercel@latest deploy --prod
Invoke-RestMethod 'https://sulmoon.vercel.app/api/health'
```

| 상태 | 확인할 곳 |
| --- | --- |
| `preview` | Vercel에서 Production에 DATABASE_URL을 등록하고 새로 배포했는지 확인 |
| `unavailable` 또는 HTTP 503 | Vercel Runtime Logs에서 연결 오류 확인. pooler 호스트, 비밀번호 인코딩, TLS, 프로젝트 활성 상태 확인 |
| `postgres`이며 `auth = False` | Supabase URL과 publishable key가 Production에 둘 다 있는지 확인 |
| `google = True` | 버튼 설정이 감지된 상태. 실제 Google 로그인으로 콜백 확인 |

## 5. API 추가하는 위치

현재 상태 확인은 [app/api/health/route.ts](app/api/health/route.ts), 로그인·등록·응모 등의 요청은 [app/api/service/route.ts](app/api/service/route.ts)에 있습니다. Next.js에서 별도 API를 만들려면 예를 들어 `app/api/example/route.ts`에 `GET` 함수를 추가하면 됩니다.

```powershell
New-Item -ItemType Directory -Path .\app\api\example -Force | Out-Null
@'
export function GET() {
  return Response.json({ ok: true })
}
'@ | Set-Content -Path .\app\api\example\route.ts -Encoding utf8

Invoke-RestMethod 'http://localhost:3000/api/example'
```

새 API가 사용자의 등록 내역이나 응답을 읽는다면 서버에서 세션과 설문 소유권을 확인하세요. 결제·쿠폰 업체의 키는 서버 환경 변수로 등록하고, 테스트 결제 제공업체 연결 지점은 [lib/providers.ts](lib/providers.ts)를 참고하세요.

## 6. GPT 설문 생성 연결

1. [OpenAI Platform API Keys](https://platform.openai.com/api-keys)에서 API 프로젝트의 키를 만듭니다. 해당 프로젝트에서 API 호출을 사용할 수 있도록 결제와 사용 한도를 확인합니다.
2. Vercel의 **Settings → Environment Variables**에서 **Type: Secret**, **Key: OPENAI_API_KEY**, **Value: 발급받은 API 키**, **Environments: Production**으로 저장합니다. 키를 저장소나 브라우저용 환경 변수에 넣지 마세요.
3. 기본 모델은 gpt-4.1-mini입니다. 다른 모델을 쓰려면 구조화된 출력을 지원하는 모델 ID를 **Config** 변수 OPENAI_SURVEY_MODEL에 저장합니다.
4. Production을 재배포한 뒤, 로그인하고 **설문 등록 → GPT 설문 도우미**에서 생성할 문항 수와 초안을 입력합니다. **GPT로 문항 만들기**를 누르고 제안을 확인한 뒤 설문에 추가합니다. 제목·카테고리·설명이 있으면 문항 생성에 함께 사용됩니다.

PowerShell에서 변수 이름을 확인하거나 새 키를 등록할 때는 다음 명령을 사용할 수 있습니다. env add가 값을 물을 때 붙여 넣으세요.

```powershell
npx.cmd vercel@latest env ls
npx.cmd vercel@latest env add OPENAI_API_KEY production
npx.cmd vercel@latest deploy --prod
```

### Groq 모델 사용

Vercel Production에 SURVEY_AI_PROVIDER=groq, GROQ_API_KEY(Secret), GROQ_SURVEY_MODEL(선택, 기본 llama-3.3-70b-versatile)을 등록하고 재배포합니다. 모델은 Groq JSON Object Mode를 지원해야 합니다. 기존 GPT 설문 도우미 화면에서 문항을 만들면 Groq로 요청하며, 서버에서 문항 수와 형식을 검증합니다. 제공업체를 지정하지 않으면 기존 OpenAI 설정을 사용합니다.
