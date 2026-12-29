# Rentrella

교내 우산 대여 서비스의 Next.js 프론트엔드입니다. [최신 Rentrella 앱·웹 시안](https://claude.ai/artifact/M3r3bYAsXxmG32fqENAzHr#artboard-aace0c6c2abd)과 [백엔드 main의 22dbf248](https://github.com/rentrella/backend/tree/22dbf2480ca5a9125f0f245d61c1aeba0bf76c6f)을 기준으로 구현했습니다.

## 실행

Node.js 24와 npm으로 검증했습니다. `.env.local`에 Spring 서버의 기본 주소를 지정하세요. 운영 주소는 [백엔드 배포 문서](https://github.com/rentrella/backend/blob/main/deploy/README.md)에서 확인할 수 있습니다.

```dotenv
API_BASE_URL=https://rentrella.https.gsmsv.site
```

```sh
npm ci
npm run dev
```

[로컬 로그인 화면](http://localhost:3000)에서 시작합니다. 위 주소로 실행하면 이메일 발송, 우산 칸 열기, 대여, 반납, 알림 전송 등이 실제 서비스에 반영됩니다.

| 화면 | 경로 | 주요 기능 |
| --- | --- | --- |
| 로그인 | `/`, `/login` | 로그인 유지, 역할에 따라 이동 |
| 회원가입 | `/signup` | 학교 이메일 인증과 가입 |
| 비밀번호 변경 | `/reset-password` | 이메일 인증 후 비밀번호 변경 |
| 우산 대여 | `/main` | 날씨, 칸별 상태, 대여·반납, 문의, 고장·분실 신고 |
| 마이페이지 | `/mypage` | 프로필, 알림 설정과 내역, 문의 답변, 분실 처리 내역 |
| 관리자 | `/admin` | 대여·연체·이벤트 조회, 잠금·열림, 학생 동기화, 메시지와 문의·분실 처리 |

작은 화면에서는 앱 시안에 맞춰 날씨와 대여 현황을 한 배너로 표시하고 마이페이지에 알림과 문의·신고 메뉴를 제공합니다. `/mypage?tab=alerts`와 `/mypage?tab=history`로 해당 내역에 바로 접근할 수 있습니다.

## 일본어 모드

로그인·회원가입 화면 아래, 마이페이지의 계정 정보, 관리자 메뉴에서 `한국어`와 `日本語`를 바꿀 수 있습니다. 선택은 `rentrella-locale` 쿠키에 저장되며 기본은 한국어입니다.

- 화면 글은 한국어 원문을 `useT()`의 `t("…")`로 감싸고, 일본어는 [app/lib/ja.ts](app/lib/ja.ts)에 추가합니다. 빠진 번역은 `npm test`가, 화면에 남은 한국어와 넘치는 글은 `npm run test:ja`가 알려 줍니다. 가입 약관은 [app/auth/signup-policies.ts](app/auth/signup-policies.ts)에 있습니다.
- 백엔드가 보내는 정해진 문구도 같은 사전으로 번역합니다. 문의, 답변, 잠금 메모, 관리자 메시지처럼 사람이 쓴 글은 원문 그대로 보여 줍니다.
- 인증 메일과 백엔드가 보내는 푸시 알림은 한국어입니다.

## 연동 기준

- 브라우저는 같은 출처의 `/api`로 요청합니다. Next.js가 HttpOnly 쿠키를 관리하며 백엔드로 Bearer 토큰을 전달합니다. 배포 시 HTTPS를 사용하세요. 관리자 권한 검증은 Spring Security가 담당합니다.
- 회원가입과 비밀번호 변경은 로그인 없이 이메일과 가장 최근 발급된 6자리 인증코드를 함께 보냅니다. 별도 검증 API는 없습니다. 브라우저 개발자 도구의 네트워크 탭에서 `POST /api/auth/signup` 응답을 확인할 수 있습니다. 잘못되거나 만료된 코드는 백엔드에서 400으로 응답하며 서버가 인증을 요구한 경우(401)와 구분합니다.
- 인증번호 안내 타이머는 백엔드 기본값에 맞춰 3분으로 표시합니다. 백엔드의 `EMAIL_CODE_VALIDITY_MINUTES`를 변경하면 빌드 전 `NEXT_PUBLIC_EMAIL_CODE_VALIDITY_MINUTES`도 같은 값으로 지정하세요. 만료 여부는 서버가 판단합니다.
- 대여 가능 목록과 칸별 상태, 내 대여 정보를 함께 확인합니다. 고장·빈 칸 신고는 칸 번호와 사유를 담아 문의로 접수합니다. 관리자만 칸을 잠그거나 해제할 수 있으며 잠금 메모는 학생에게 공개됩니다.
- 같은 대여에서 우산과 키의 분실을 각각 신고할 수 있습니다. 관리자는 유형별로 조회하고 종결 사유를 기록합니다. 종결 후에는 다시 열 수 없습니다.
- 대여와 반납 성공은 장비 명령 접수를 의미합니다. 메인과 마이페이지는 변경 직후와 60초마다, 관리자 화면은 30초마다 다시 조회합니다.
- 기기 전용 `GET /api/commands/latest?deviceId=…`와 `POST /api/commands/{commandId}/complete`는 기기에서 제공하는 `X-Device-Key`를 전달합니다. 브라우저에 키를 저장하지 않으며 사용자 세션으로 기기 명령을 완료하지 않습니다. 자동 닫힘은 [서버와 기기에서 처리](https://github.com/rentrella/backend/blob/22dbf2480ca5a9125f0f245d61c1aeba0bf76c6f/docs/operations-api.md)합니다.
- 앱 내 알림 조회, 개별·전체 읽음, 읽은 알림 삭제, 수신 설정을 지원합니다. 웹 푸시 토큰 등록 및 해제는 제외했습니다.
- 학생 동기화는 `POST /admin/students/sync`로 실행하며 처리 인원만 반환합니다. 관리자 화면의 학생 정보는 대여 기록의 학번과 사용자 ID를 사용합니다.
- 프로필 응답에 정상 반납 횟수, 제때 반납률이 없어 총 대여 횟수, 알림 수신 여부와 현재 대여 상태를 표시합니다. 비밀번호는 조회하거나 표시하지 않습니다.

## 검증

```sh
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:ui
```

테스트는 빌드 결과를 사용합니다. 포트 3349에서 임시 Next.js 서버를 실행하며 백엔드는 로컬 모의 서버로 교체합니다. [검사 대상](tests/backend-routes.txt)은 웹 40개와 기기 전용 2개입니다. 백엔드 컨트롤러가 변경되면 목록과 모의 응답을 함께 갱신하세요.

UI 테스트는 API 검사 후 실제 화면에서 웹용 경로 40개가 모두 성공 응답을 받는지 확인합니다. 설치된 Chrome을 쓸 때는 PowerShell에서 `$env:TEST_BROWSER='chrome'`을 설정하면 Chromium 설치 단계를 생략할 수 있습니다. 테스트 화면은 `.next/ui`에 저장됩니다. 실제 메일 발송, 장비 동작, 운영 서버 배포 상태는 이 테스트로 확인할 수 없습니다.
