import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkUI(origin) {
  const browser = await chromium.launch({ headless: true, channel: process.env.TEST_BROWSER });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, locale: "ko-KR" });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    let testingExpiry = false;
    let refreshCount = 0;
    page.on("response", res => {
      if (res.url().endsWith("/auth/reissue")) refreshCount++;
      if (res.status() >= 400 && !(testingExpiry && res.status() === 401)) errors.push(res.status() + " " + res.url());
    });
    const button = (name, root = page) => root.getByRole("button", { name, exact: true }).first();
    const link = name => page.getByRole("link", { name, exact: true });
    const modal = page.getByRole("dialog");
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
    await snapshot("main");
    testingExpiry = true;
    await page.context().clearCookies({ name: "rentrella-access" });
    await page.reload();
    await page.getByText("총 12개 중 10개 가능").waitFor();
    assert.equal(refreshCount, 1, "concurrent requests must share one refresh");
    testingExpiry = false;
    await button("대여하기").click();
    await button("대여하기", modal).click();
    await page.getByText("현재 우산을 대여하고 있어요.").waitFor();
    await snapshot("renting");
    await button("반납하기").click();
    await button("반납하기", modal).click();
    await page.getByText("총 12개 중 10개 가능").waitFor();
    await link("마이페이지로 이동").click();
    await page.getByText("인증된 계정 정보").waitFor();
    await snapshot("account");
    await button("문의하기").click();
    await modal.waitFor();
    await snapshot("inquiry");
    await button("닫기", modal).click();
    await button("알림 설정").click();
    await button("알림 허용", modal).click();
    await page.getByText("알림 설정을 저장했습니다.").waitFor();
    await button("알림 내역").click();
    await page.getByText("미확인 1개").waitFor();
    await snapshot("alerts");
    await button("알림 전체 읽기").click();
    await page.getByText("미확인 0개").waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-alerts");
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
    await button("강제 열림").click();
    await modal.waitFor();
    await button("취소", modal).click();
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-admin");
    await button("대시보드").click();
    await snapshot("mobile-dashboard");
    await button("대여 학생").click();
    await snapshot("mobile-students");
    await button("문의 관리").click();
    await button("답변하기").click();
    await modal.waitFor();
    await snapshot("mobile-answer");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
