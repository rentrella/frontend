# 웹 푸시 설정

Firebase 프로젝트에 웹 앱을 등록하고 Cloud Messaging의 웹 푸시 인증서에서 공개 VAPID 키를 확인합니다. 프론트 서버의 환경변수에 다음 값을 설정합니다.

| 변수 | 값 |
| --- | --- |
| `FIREBASE_WEB_API_KEY` | Firebase 웹 앱 API 키 |
| `FIREBASE_WEB_AUTH_DOMAIN` | 웹 앱의 authDomain (선택) |
| `FIREBASE_WEB_PROJECT_ID` | projectId |
| `FIREBASE_WEB_MESSAGING_SENDER_ID` | messagingSenderId |
| `FIREBASE_WEB_APP_ID` | appId |
| `FIREBASE_WEB_VAPID_KEY` | 웹 푸시 공개 VAPID 키 |

백엔드 Firebase Admin은 같은 프로젝트를 사용해야 합니다. 백엔드의 `app.push.enabled`와 서비스 계정 인증 정보도 설정되어 있어야 합니다. 서비스 계정 개인 키와 VAPID 개인 키는 프론트 환경변수에 넣지 않습니다.

`npm run dev`와 `npm run build`는 서비스 워커를 먼저 생성합니다. HTTPS 또는 localhost에서 로그인한 후 안내 창의 ‘알림 허용’을 누르면 브라우저 권한 창이 열립니다. 브라우저가 이미 차단한 경우 주소 표시줄의 사이트 설정에서 권한을 변경해야 합니다.

설정이 없으면 웹 푸시 안내를 표시하지 않습니다. 마이페이지 알림 내역은 계속 사용할 수 있습니다. 실제 발송은 같은 Firebase 프로젝트의 백엔드 설정과 등록된 브라우저 토큰이 필요합니다.
