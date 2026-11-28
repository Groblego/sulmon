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
2. 등록자 계정으로 로그인해 설문을 작성합니다. **Google Forms 가져오기**로 공개 응답 링크에서 문항을 복사하거나 직접 문항을 추가하고 응답 미리보기를 엽니다.
3. 5,000원 상품과 당첨자 10명을 선택합니다. 경품 금액 50,000원, 수수료 5,000원, 총액 55,000원을 확인합니다. **결제 실패 테스트** 또는 **결제 취소**를 누른 뒤 **테스트 결제 및 게시**를 누릅니다. 실제 청구는 없습니다.
4. 참여자 계정에서 공개 설문 링크를 엽니다. sulMoon에서 필수 문항에 응답하고 **응답 제출 및 응모**를 누릅니다.
5. **내 설문**에서 설문 응답을 CSV로 받습니다. 마감 후 **당첨자 추첨**을 눌러 당첨자 수와 **테스트 발송 완료** 상태를 확인합니다.

자동 검증은 별도 임시 데이터베이스를 사용합니다.

```bash
npx playwright install chromium
npm run build
npm test
```

시스템 Chromium을 사용하려면 `CHROMIUM_PATH=/usr/bin/chromium npm test`를 실행합니다. 검증은 모바일 크기와 카카오톡·인스타그램 User-Agent를 모사합니다. 실제 앱 검증에는 공개 HTTPS 배포가 필요합니다.

## Google Forms 가져오기

설문 등록의 기본 정보에서 공개 응답 링크(`forms.gle` 또는 `docs.google.com/forms/.../viewform`)를 가져오면 제목, 설명, 문항, 보기, 필수 여부가 채워집니다. 가져오기 직후 표시되는 문항을 검토하고 수정하세요. 결제 화면에서 게시할 문항을 다시 확인하거나 편집 화면으로 돌아갈 수 있습니다. 응답은 sulMoon에 저장되며 Google Forms에는 전송되지 않습니다.

단답형, 장문형, 객관식, 드롭다운(객관식으로 변환), 체크박스를 지원합니다. 선형 배율은 숫자 보기와 양끝 설명을 가져옵니다. 순서대로 진행하는 섹션과 안내문은 원래 위치에 표시됩니다. 객관식과 체크박스의 직접 입력형 ‘기타’ 보기도 가져옵니다. 로그인 제한 폼이나 섹션 분기, 파일 업로드, 응답 유효성 규칙 등 sulMoon으로 옮길 수 없는 설정은 검토가 필요한 항목으로 표시됩니다. 가능한 내용은 초안에 남고, 편집 화면에서 문항을 수정하거나 제거한 후 게시할 수 있습니다. 서버에서 `forms.gle`과 `docs.google.com`에 HTTPS로 접근할 수 있어야 합니다.

기존 외부 링크 설문은 새 응모가 종료됩니다. 기존 응모와 추첨 관리는 유지됩니다. 다시 모집하려면 원본 링크를 가져와 sulMoon 설문으로 새로 게시하세요.

## Supabase 및 배포

[.env.example](.env.example)을 참고해 Supabase Auth에서 Google 제공업체를 활성화하고 프로젝트 URL과 publishable key를 설정합니다. Google 전용으로 사용하려면 Supabase의 Email 제공업체도 끄세요. 서버 전용 환경 변수 `DATABASE_URL`에는 Postgres 접속 정보와 TLS 설정을 넣습니다. 데이터는 Supabase REST API에 노출하지 않는 sulmon_private 스키마에 저장됩니다. 최초 실행에서 스키마와 테이블을 생성하므로 초기화에 필요한 DB 권한을 부여하세요. `APP_URL`을 공개 HTTPS 주소로 설정하면 설문별 Open Graph 이미지와 정규 URL에 그 주소가 사용됩니다. 설정 후 `npm run build`와 `npm start`를 실행하세요.

PGlite와 데모 인증은 단일 프로세스 시안용입니다. 프로덕션 모드의 테스트 빌드를 데모로 실행할 때는 `DEMO_MODE=true`를 명시하세요. 현재 MVP는 DB 쓰기를 단일 트랜잭션으로 직렬화합니다. 처리량이 중요해지면 설문, 응모, 주문과 추첨을 독립 테이블로 분리할 수 있습니다.

### Supabase Auth 없이 이메일 인증번호로 로그인

Resend에서 발신 도메인을 인증하고 이메일 발송 권한이 있는 API 키를 만드세요. 서버 환경에 아래 값을 설정합니다.

| 변수 | 설정 값 |
| --- | --- |
| `RESEND_API_KEY` | Resend 발송용 API 키 |
| `EMAIL_FROM` | 인증된 발신 주소. 예: `sulMoon <login@example.com>` |
| `EMAIL_AUTH_SECRET` | 인증번호를 보호할 임의의 서버 비밀값. `openssl rand -hex 32`로 생성합니다. |
| `DATABASE_URL` | 운영에서 계정·세션·설문을 보관할 Postgres 연결 주소. 현재 Postgres를 그대로 사용할 수 있습니다. |

Resend 환경 변수 세 가지가 모두 설정되면 로그인 화면에 이메일 인증번호 방식이 표시됩니다. Supabase Google 로그인도 설정한 경우 두 방식 모두 사용할 수 있어요. 같은 이메일로 로그인해도 두 방식은 별도 계정으로 처리됩니다. 첫 인증 시 계정이 생성되며, 인증번호는 10분 동안 유효하고 한 번만 사용할 수 있습니다. 이메일마다 1분 간격 및 시간당 5회, 서비스 전체는 UTC 기준 하루 100회까지 발송을 요청할 수 있습니다. 제한된 클라우드 네트워크에서는 `api.resend.com` HTTPS 접근이 필요합니다. 로컬 개발에서는 `DATABASE_URL` 없이 PGlite를 사용할 수 있습니다.

기존 Supabase Auth 계정과 새 이메일 계정은 서로 다른 계정 ID를 사용합니다. 기존 사용자의 설문·보관함 소유권을 이전해야 하는 운영 환경에서는 기존 구성을 유지한 상태에서 계정별 데이터 이전을 계획한 후 전환하세요.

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

설문 등록은 전용 페이지에서 진행합니다. 설문마다 참고 자료를 최대 3개, 파일당 3MB까지 올릴 수 있습니다. 지원 형식은 JPG, PNG, WebP, MP4, WebM, PDF, TXT입니다. 게시하면 참고 자료가 공개 상세 화면에 표시됩니다. 미게시 첨부 자료는 등록자만 볼 수 있으며, 업로드 7일이 지나면 다음 업로드 때 정리됩니다.

### 그로블 결제 연동 기반

설문 등록의 최종 단계에서 서버가 경품 금액과 수수료를 계산하고 비공개 Postgres 주문에 설문 초안과 금액을 저장합니다. 브라우저는 테스트 승인 시 주문 ID와 모의 결과만 보냅니다. 주문 소유자를 확인한 뒤 테스트 승인 기록과 설문 공개를 하나의 트랜잭션에서 처리합니다. 동일 주문을 다시 승인해도 설문은 한 번만 게시됩니다.

현재 주문은 테스트 전용입니다. 그로블을 연결할 때는 공식 샌드박스 문서에서 주문 생성, 승인 결과 조회 또는 서명 검증 방법을 확인한 후 서버에서 주문 번호·통화·금액·결제 상태를 대조해야 합니다. 실결제 모드에서는 브라우저가 테스트 성공을 요청하는 경로와 이전 테스트 게시 API를 닫고, 그로블의 검증된 결과에만 게시를 연결해야 합니다. 실제 청구 및 정산 계정 설정은 보호자나 계약 권한이 있는 운영자와 진행하세요.
