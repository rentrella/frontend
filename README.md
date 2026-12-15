# Rentrella

교내 우산 대여 서비스의 Next.js 프론트엔드입니다. [Figma Web](https://www.figma.com/design/pGD4CTm0NR62OIPRV7l3ti/Rentrella?node-id=0-1)과 [백엔드 main의 23a5146](https://github.com/rentrella/backend/tree/23a5146e05dbbc83bca676d6450a88181433d5eb)을 기준으로 구현했습니다.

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

## 연동 기준

- 브라우저는 같은 출처의 `/api`로 요청합니다. Next.js가 HttpOnly 쿠키를 관리하며 백엔드로 Bearer 토큰을 전달합니다. 배포 시 HTTPS를 사용하세요. 관리자 권한 검증은 Spring Security가 담당합니다.
- 이메일 인증코드는 회원가입 또는 비밀번호 변경 요청에 함께 보냅니다. 별도 검증 API는 없습니다.
- 대여와 반납 성공은 장비 명령 접수를 의미합니다. 메인과 마이페이지는 변경 직후와 60초마다, 관리자 화면은 30초마다 다시 조회합니다.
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

테스트는 빌드 결과를 사용합니다. 포트 3349에서 임시 Next.js 서버를 실행하며 백엔드는 로컬 모의 서버로 교체합니다. UI 테스트는 API 검사도 함께 실행합니다. 설치된 Chrome을 쓸 때는 PowerShell에서 `$env:TEST_BROWSER='chrome'`을 설정하면 Chromium 설치 단계를 생략할 수 있습니다. 테스트 화면은 `.next/ui`에 저장됩니다.
