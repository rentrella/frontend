import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkUI(origin, webRoutes) {
  const browser = await chromium.launch({ headless: true, channel: process.env.TEST_BROWSER });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, locale: "ko-KR" });
    page.setDefaultTimeout(8000);
    const errors = [];
    const covered = new Set();
    page.on("pageerror", error => errors.push(error.message));
    let testingExpiry = false;
    let expectedSignupError = 0;
    let refreshCount = 0;
    page.on("response", res => {
      if (res.ok() && res.url().startsWith(origin + "/api/")) {
        const path = new URL(res.url()).pathname.slice(4).replace(/\/\d+(?=\/|$)/g, "/:id");
        covered.add(res.request().method() + " " + path);
      }
      if (res.url().endsWith("/auth/reissue")) refreshCount++;
      if (res.url().endsWith("/auth/signup") && res.status() === expectedSignupError) return;
      if (res.status() >= 400 && !(testingExpiry && res.status() === 401)) errors.push(res.status() + " " + res.url());
    });
    const button = (name, root = page) => root.getByRole("button", { name, exact: true }).first();
    const link = name => page.getByRole("link", { name, exact: true });
    const modal = page.getByRole("dialog");
    async function confirmOperation(name) {
      await button(name, modal).click();
      await modal.waitFor({ state: "hidden" });
      await page.getByText(name + " 요청을 처리했습니다.").waitFor();
    }
    async function snapshot(name) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: ".next/ui/" + name + ".png", animations: "disabled" });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name + " overflow");
      console.log(name, "OK");
    }
    async function login(email) {
      await page.getByLabel("이메일", { exact: true }).fill(email);
      await page.getByLabel("비밀번호", { exact: true }).fill("test123!");
      await button("로그인 하기").click();
    }

    await page.goto(origin);
    await snapshot("login");
    await link("회원가입").click();
    await page.getByRole("heading", { name: "회원가입" }).waitFor();
    await page.getByLabel("이메일", { exact: true }).fill("s00000@gsm.hs.kr");
    await button("인증코드 발송").click();
    await page.getByLabel("인증코드", { exact: true }).waitFor();
    await snapshot("signup");
    const fillPassword = async () => {
      await page.getByLabel("인증코드", { exact: true }).fill("012345");
      await page.getByLabel("비밀번호", { exact: true }).fill("test123!");
      await page.getByLabel("비밀번호 확인", { exact: true }).fill("test123!");
    };
    await fillPassword();
    await button("개인정보 수집 및 이용에 동의").click();
    await modal.locator('[tabindex="0"]').press("End");
    await button("확인했습니다", modal).click();
    const code = page.getByLabel("인증코드", { exact: true });
    for (const [value, status, message] of [
      ["001111", 400, "인증코드가 올바르지 않거나 만료되었습니다."],
      ["401000", 401, "회원가입 처리 중 서버에서 인증 오류가 발생했습니다(401)"],
    ]) {
      expectedSignupError = status;
      await code.fill(value);
      await button("회원가입 하기").click();
      await page.getByText(message).waitFor();
      assert.equal(refreshCount, 0);
    }
    expectedSignupError = 0;
    await button("재발송").click();
    await page.locator('input[autocomplete="one-time-code"][value=""]').waitFor();
    await code.fill("012345");
    await button("회원가입 하기").click();
    await page.getByText("회원가입 완료").waitFor();
    await page.goto(origin + "/reset-password");
    await snapshot("reset");
    await page.getByLabel("이메일", { exact: true }).fill("s00000@gsm.hs.kr");
    await button("인증코드 발송").click();
    await fillPassword();
    await button("비밀번호 변경하기").click();
    await page.getByText("비밀번호 변경 완료").waitFor();
    await page.goto(origin + "/login");
    await login("s00000@gsm.hs.kr");
    await page.getByText("총 12개 중 10개 가능").waitFor();
    await page.getByText(/현재 날씨/).waitFor();
    await page.getByText("손잡이 교체 중").waitFor();
    await page.getByText("다른 사용자가 대여 중입니다.").waitFor();
    await snapshot("main");
    testingExpiry = true;
    await page.context().clearCookies({ name: "rentrella-access" });
    await page.reload();
    await page.getByText("총 12개 중 10개 가능").waitFor();
    assert.equal(refreshCount, 1, "concurrent requests must share one refresh");
    testingExpiry = false;
    await button("고장·빈 칸 신고").click();
    await modal.getByLabel("우산 칸").selectOption("2");
    await modal.getByLabel("신고 사유").selectOption("NO_UMBRELLA");
    await button("신고하기", modal).click();
    await page.getByText(/관리자에게 신고했습니다/).waitFor();
    await button("대여하기").click();
    await button("대여하기", modal).click();
    await page.getByText("현재 우산을 대여하고 있어요.").waitFor();
    await page.getByText("내가 대여 중입니다.").waitFor();
    await snapshot("renting");
    for (const [category, description] of [["UMBRELLA", "운동장에서 분실"], ["KEY", "교실에서 분실"]]) {
      await button("분실 신고").click();
      await modal.getByLabel("분실 유형").selectOption(category);
      await modal.getByLabel("분실 경위").fill(description);
      await button("분실 신고하기", modal).click();
      await page.getByText("분실 신고를 접수했습니다.").waitFor();
    }
    await button("반납하기").click();
    await button("반납하기", modal).click();
    await page.getByText("총 12개 중 10개 가능").waitFor();
    await link("마이페이지로 이동").click();
    await page.getByText("인증된 계정 정보").waitFor();
    await snapshot("account");
    await button("내 문의 및 분실 신고 내역").click();
    await modal.getByText("[고장·빈 칸 신고] 우산 #02 · 우산 없음").waitFor();
    await modal.getByText(/키 분실 ·/).waitFor();
    await modal.getByText(/우산 분실 ·/).waitFor();
    await snapshot("history");
    await button("닫기", modal).click();
    await button("문의하기").click();
    await modal.waitFor();
    await snapshot("inquiry");
    await button("닫기", modal).click();
    await button("알림 설정").click();
    await button("알림 허용", modal).click();
    await page.getByText("알림 설정을 저장했습니다.").waitFor();
    await button("알림 내역").click();
    await page.getByText("미확인 2개").waitFor();
    await snapshot("alerts");
    await page.getByText("우산 반납이 처리되었습니다.").click();
    await page.getByText("미확인 1개").waitFor();
    await button("알림 전체 읽기").click();
    await page.getByText("미확인 0개").waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-alerts");
    await button("읽은 알림 전체 삭제").click();
    await button("삭제", modal).click();
    await page.getByText("아직 받은 알림이 없어요.").waitFor();
    await link("우산 목록").click();
    await page.getByText("총 12개 중 10개 가능").waitFor();
    await snapshot("mobile-main");
    await button("로그아웃").click();
    await button("로그아웃", modal).click();
    await page.waitForURL("**/login");
    await snapshot("mobile-login");
    await page.setViewportSize({ width: 1440, height: 1024 });
    await login("admin@example.com");
    await page.getByText("우산 대여 관리자 페이지").waitFor();
    await snapshot("admin");
    await button("잠금 제어").click();
    await page.getByText("반납 기한이 지났습니다.").waitFor();
    const firstSlot = page.getByRole("article").filter({ hasText: "우산 #01" });
    await button("잠금", firstSlot).click();
    await modal.getByLabel("잠금 사유").selectOption("MAINTENANCE");
    await modal.getByRole("textbox").fill("정기 점검 중입니다.");
    await button("우산 칸 잠금 설정", modal).click();
    await firstSlot.getByText("정기 점검 중입니다.").waitFor();
    await button("잠금 해제", firstSlot).click();
    await button("우산 칸 잠금 설정", modal).click();
    await firstSlot.getByText("대여 가능합니다.").waitFor();
    await button("강제 열림").click();
    await confirmOperation("우산 칸 열기");
    await button("전체 잠금").click();
    await confirmOperation("전체 잠금 설정");
    await button("전체 해제").click();
    await confirmOperation("전체 잠금 설정");
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-admin");
    await button("대시보드").click();
    await snapshot("mobile-dashboard");
    await button("대여 학생").click();
    await snapshot("mobile-students");
    await button("학생 정보 동기화").click();
    await button("학생 정보 동기화", modal).click();
    await page.getByText("학생 2명의 정보를 동기화했습니다.").waitFor();
    await button("메시지").click();
    await modal.getByLabel("메시지").fill("반납 안내입니다.");
    await confirmOperation("수동 메시지 전송");
    await button("제한").click();
    await modal.locator('input[type="date"]').fill("2027-01-02");
    await confirmOperation("학생 대여 제한");
    await button("반납 알림").click();
    await confirmOperation("반납 알림 전송");
    await button("기록").click();
    await modal.getByLabel("처리 메모").fill("반납 안내 완료");
    await confirmOperation("연체 처리 기록");
    await page.getByText("반납 안내 완료").waitFor();
    await button("로그 확인").click();
    await page.getByText("우산 #03 · 대여").waitFor();
    await button("분실 신고").click();
    await page.getByText("운동장에서 분실").waitFor();
    await page.getByLabel("분실 유형").selectOption("KEY");
    await page.getByText("운동장에서 분실").waitFor({ state: "hidden" });
    await page.getByText("교실에서 분실").waitFor();
    await page.getByText("테스트 · 2112 · s00000@gsm.hs.kr").waitFor();
    await snapshot("mobile-losses");
    await button("처리 상태 변경").click();
    const status = modal.getByLabel("처리 상태");
    assert.equal(await status.locator("option").count(), 2);
    await status.selectOption("RESOLVED");
    const note = modal.getByLabel("종결 사유");
    assert.equal(await note.getAttribute("required"), "");
    await note.fill("   ");
    await button("분실 신고 처리", modal).click();
    await modal.getByText("종결 사유를 입력해 주세요.").waitFor();
    await note.fill("키 회수 완료");
    await button("분실 신고 처리", modal).click();
    await page.getByText("처리 내용 · 키 회수 완료").waitFor();
    assert.equal(await button("처리 상태 변경").count(), 0);
    await page.getByLabel("분실 유형").selectOption("UMBRELLA");
    await page.getByText("운동장에서 분실").waitFor();
    assert.equal(await page.getByText("교실에서 분실").count(), 0);
    await button("문의 관리").click();
    await button("답변하기").click();
    await modal.waitFor();
    await snapshot("mobile-answer");
    await modal.getByLabel("답변 내용").fill("확인했습니다.");
    await confirmOperation("문의 답변");
    await page.getByText("확인했습니다.").waitFor();
    await button("처리 완료").click();
    await confirmOperation("문의 완료");
    await button("처리 완료").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    assert.deepEqual(covered, new Set(webRoutes));
    console.log("UI requested all " + covered.size + " web routes successfully.");
  } finally {
    await browser.close();
  }
}
