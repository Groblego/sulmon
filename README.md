# sulMoon

설문을 게시하고 응답자를 경품 추첨에 응모시키는 한국어 웹 서비스입니다. Next.js, TypeScript, Tailwind CSS를 사용합니다.

## 실행

Node.js 22 이상에서 실행하세요.

```bash
npm ci
npm run dev
```

브라우저에서 http://localhost:3000 을 엽니다. 별도 서비스 없이 실행하면 PGlite가 .local/postgres에 데이터를 저장하고 공개 설문 7개를 넣습니다. 로그인에서 등록자·참여자 데모 계정을 선택하세요. 역할을 바꾸려면 계정 메뉴에서 로그아웃하거나 별도 브라우저 프로필을 사용하세요. 데모 계정은 테스트용 공용 계정이므로 실제 응모자 데이터를 입력하지 마세요.

## 테스트 시나리오

1. 홈의 검색, 카테고리, 정렬을 바꿉니다. 공유 버튼이나 링크 복사로 설문 상세를 엽니다.
2. 등록자 계정으로 로그인해 설문을 작성합니다. 외부 방식에서는 HTTPS 주소를 입력합니다. 직접 작성 방식에서는 문항을 추가하고 응답 미리보기를 엽니다.
3. 5,000원 상품과 당첨자 10명을 선택합니다. 경품 금액 50,000원, 수수료 5,000원, 총액 55,000원을 확인합니다. **결제 실패 테스트** 또는 **결제 취소**를 누른 뒤 **테스트 결제 및 게시**를 누릅니다. 실제 청구는 없습니다.
4. 참여자 계정에서 공개 설문 링크를 엽니다. 직접 설문에 응답하거나 외부 설문에서 돌아와 **응답 완료**를 누릅니다. 기본 목록의 생성형 AI 설문은 로컬 외부 이동 데모를 제공합니다.
5. **내 설문**에서 외부 설문 응모를 승인하고, 직접 설문의 응답을 CSV로 받습니다. 마감 후 **당첨자 추첨**을 눌러 당첨자 수와 **테스트 발송 완료** 상태를 확인합니다.

자동 검증은 별도 임시 데이터베이스를 사용합니다.

```bash
npx playwright install chromium
npm run build
npm test
```

시스템 Chromium을 사용하려면 `CHROMIUM_PATH=/usr/bin/chromium npm test`를 실행합니다. 검증은 모바일 크기와 카카오톡·인스타그램 User-Agent를 모사합니다. 실제 앱 검증에는 공개 HTTPS 배포가 필요합니다.

## Supabase 및 배포

[.env.example](.env.example)을 참고해 Supabase Auth 이메일 로그인과 확인 메일을 활성화하고 프로젝트 URL과 publishable key를 설정합니다. 가입 확인 메일에 사용할 사이트 URL을 서비스 주소로 등록하세요. 서버 전용 환경 변수 `DATABASE_URL`에는 Postgres 접속 정보와 TLS 설정을 넣습니다. 데이터는 Supabase REST API에 노출하지 않는 sulmon_private 스키마에 저장됩니다. 최초 실행에서 스키마와 테이블을 생성하므로 초기화에 필요한 DB 권한을 부여하세요. `APP_URL`을 공개 HTTPS 주소로 설정하면 설문별 Open Graph 이미지와 정규 URL에 그 주소가 사용됩니다. 설정 후 `npm run build`와 `npm start`를 실행하세요.

PGlite와 데모 인증은 단일 프로세스 시안용입니다. 프로덕션 모드의 테스트 빌드를 데모로 실행할 때는 `DEMO_MODE=true`를 명시하세요. 현재 MVP는 DB 쓰기를 단일 트랜잭션으로 직렬화합니다. 처리량이 중요해지면 설문, 응모, 주문과 추첨을 독립 테이블로 분리할 수 있습니다.

## 실제 결제와 발송 연결

[lib/providers.ts](lib/providers.ts)에 수수료율과 테스트 결제·발송 어댑터가 있습니다. 실제 결제는 결제사 주문을 생성하고 서명, 거래 금액, 주문 ID와 결제 성공 상태를 서버에서 검증해야 합니다. 기존 중복 처리 방지에 결제사 주문 키와 웹훅 처리 이력을 추가합니다. 실제 발송은 추첨 트랜잭션에서 작업을 등록하고 별도 작업자가 발송사 API를 호출해 재시도 및 건별 결과를 저장하도록 연결합니다.

### Supabase와 Google 계정 로그인 연결

1. Supabase 프로젝트의 **Connect**에서 서버용 Postgres URI를 복사합니다. IPv4 환경에서는 Session pooler URI를 사용할 수 있습니다. 비밀번호를 채우고 URI의 특수문자를 인코딩한 뒤 TLS를 사용하세요.
2. 프로젝트의 **Project Settings → API Keys**에서 publishable key를 복사합니다. `.env.example`을 `.env.local`로 복사하고 배포 환경에도 같은 변수 이름을 등록합니다.

   | 변수 | 예시 또는 출처 |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
   | `DATABASE_URL` | Connect에서 받은 Postgres URI, 서버 전용 |
   | `APP_URL` | 로컬 `http://localhost:3000`, 배포 시 서비스의 HTTPS 주소 |
   | `ENABLE_GOOGLE_LOGIN` | Google 제공업체 설정을 마친 뒤 `true` |

3. [Google Auth Platform](https://console.cloud.google.com/auth/overview)에서 **Branding**, **Audience**, **Data Access**를 설정합니다. 테스트 모드에서는 **Test users**에 실제 테스트에 사용할 Google 계정을 추가합니다.
4. **Clients → Create client → Web application**에서 OAuth 클라이언트를 만들고 **Authorized redirect URIs**에 Supabase의 Google 제공업체 화면에 표시된 콜백 주소를 추가합니다. 기본 주소는 `https://PROJECT_REF.supabase.co/auth/v1/callback`입니다.
5. Supabase의 **Authentication → Sign In / Providers → Google**을 켜고 Google Client ID와 Client Secret을 등록합니다. Google Client Secret은 이 설정에만 입력하세요.
6. Supabase **Authentication → URL Configuration**의 **Site URL**에 배포 주소를 설정합니다. **Redirect URLs**에는 `http://localhost:3000/auth/callback`과 배포 주소의 `/auth/callback`을 추가합니다. 앱이 로그인 전 경로를 짧게 보관해 인증 후 해당 화면으로 돌아갑니다.
7. 서버를 재시작하거나 다시 배포합니다. 로그아웃 상태에서 설문 상세의 **참여하기 → Google로 계속하기**로 진행하고, 로그인 후 해당 설문으로 복귀하는지 확인합니다. 카카오톡·인스타그램 인앱 브라우저에서 Google 로그인이 제한되면 링크를 복사해 기본 브라우저에서 참여하세요.

[Supabase 공식 Google 로그인 문서](https://supabase.com/docs/guides/auth/social-login/auth-google) · [리디렉션 URL 문서](https://supabase.com/docs/guides/auth/redirect-urls)

Windows에서 Vercel 배포, Supabase 및 Google 로그인, API 테스트를 따라 하려면 [PowerShell 배포 안내](DEPLOY-POWERSHELL.md)를 참고하세요.

## GPT 설문 도우미와 보관함

서버 환경에 `OPENAI_API_KEY`를 설정하면 설문 등록 화면의 **GPT 설문 도우미**를 사용할 수 있습니다. 필요하면 구조화된 응답을 지원하는 모델을 `OPENAI_SURVEY_MODEL`로 지정합니다. 기본 모델은 `gpt-4.1-mini`입니다. 제한된 클라우드 네트워크에서는 OpenAI API의 `api.openai.com`에 대한 HTTPS 접근이 필요합니다.

계정별 생성 요청은 UTC 기준 하루 20회까지 가능합니다. 문항 수(1~20개)와 질문 초안을 입력하면 GPT가 질문과 문항 유형, 보기를 제안합니다. **설문에 추가**를 누르면 현재 문항 뒤에 추가되며 편집기에서 수정할 수 있습니다. 생성에 성공하면 프롬프트와 생성 문항이 보관함에 저장됩니다. **보관함 → 현재 설문 저장**으로 미완성 설문을 저장하고 같은 계정에서 다시 열 수 있습니다. 게시된 설문은 기존 **내 설문**에서 관리합니다.

Supabase Auth와 해당 프로젝트의 `DATABASE_URL`을 사용하면 보관함은 Supabase Postgres의 비공개 스키마에 계정별로 저장됩니다. 로컬 데모는 같은 흐름을 PGlite로 실행합니다. 데모 계정은 공유되므로 비공개 설문이나 개인정보가 포함된 초안을 입력하지 마세요. 생성 요청 시 질문 초안이 OpenAI API로 전송됩니다.

### 외부 설문을 내부 설문으로 가져오기

설문 등록의 **외부 설문 가져오기**에서 로그인 없이 열리는 Google Forms 응답용 링크를 읽거나, 네이버폼 등의 문항을 텍스트로 붙여넣습니다. 네이버폼 링크 자체는 자동으로 읽지 않습니다. 빈 줄로 문항을 구분하고 보기마다 줄을 바꿉니다. `[객관식 필수]`, `[체크박스]`, `[장문형]`, `[단답형]`을 질문 앞에 붙일 수 있습니다.

공개 Google Forms 가져오기는 응답 페이지의 데이터 형식에 의존합니다. 런타임에서 `forms.gle`과 `docs.google.com`으로 HTTPS 요청을 보낼 수 있어야 합니다. 제한되거나 형태가 달라져 읽기 어려운 폼은 문항 붙여넣기를 이용하세요. 가져온 문항을 검토하고 수정한 뒤 게시합니다. 분기, 검증 규칙, 기타 입력, 파일 업로드는 복제하지 않습니다. 새 응답은 sulMoon에만 저장되며 서버에 제출되면 자동으로 응모됩니다. 기존 외부 링크 등록 방식에는 게시자 승인 절차가 적용됩니다.
