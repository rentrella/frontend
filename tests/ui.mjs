import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkUI(origin, webRoutes, addAlarm) {
  const browser = await chromium.launch({ headless: true, channel: process.env.TEST_BROWSER });
  try {
    if (process.argv.includes("--ja")) {
      await checkJapanese(browser, origin);
      return;
    }
    if (process.env.TEST_PUSH_ONLY) {
      await checkPushUI(browser, origin);
      return;
    }
    const context = await browser.newContext({ viewport: { width: 1440, height: 1024 }, locale: "ko-KR" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    const covered = new Set();
    page.on("pageerror", error => errors.push(error.message));
    let testingExpiry = false;
    let expectedSignupError = 0;
    let rejectingDelete = false;
    let refreshCount = 0;
    page.on("response", res => {
      if (res.ok() && res.url().startsWith(origin + "/api/")) {
        const path = new URL(res.url()).pathname.slice(4).replace(/\/\d+(?=\/|$)/g, "/:id");
        covered.add(res.request().method() + " " + path);
      }
      if (res.url().endsWith("/auth/reissue")) refreshCount++;
      if (res.url().endsWith("/auth/signup") && res.status() === expectedSignupError) return;
      if (rejectingDelete && res.url().endsWith('/api/alarm/read') && res.request().method() === 'DELETE' && res.status() === 500) return;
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
    async function selectTheme(name) {
      await button(name).click();
      await page.locator('.account-theme [aria-pressed="true"]').filter({ hasText: name }).waitFor();
      await page.locator("html:not([data-theme-changing])").waitFor({ state: "attached" });
      assert.equal(new URL(page.url()).pathname, "/mypage", "테마를 바꿔도 마이페이지에 남아야 합니다.");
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
    let documentNavigations = 0;
    page.on("request", request => { if (request.resourceType() === "document") documentNavigations++; });
    const emailInput = page.getByLabel("이메일", { exact: true });
    const fieldBox = () => emailInput.locator("..").boundingBox();
    const initialField = await fieldBox();
    await emailInput.fill("s00000@gsm.hs.kr");
    await emailInput.blur();
    const filledField = await fieldBox();
    await emailInput.focus();
    const focusedField = await fieldBox();
    for (const box of [filledField, focusedField]) {
      assert.equal(box.width, initialField.width, "자동입력 후 입력창 너비가 바뀌면 안 됩니다.");
      assert.equal(box.height, initialField.height, "자동입력 후 입력창 높이가 바뀌면 안 됩니다.");
    }
    await link("회원가입").click();
    await page.getByRole("heading", { name: "회원가입" }).waitFor();
    await page.getByLabel("이메일", { exact: true }).fill("s00000@gsm.hs.kr");
    await button("인증번호 받기").click();
    await page.getByLabel("인증번호", { exact: true }).waitFor();
    await snapshot("signup");
    const signupPassword = page.getByLabel("비밀번호", { exact: true });
    const signupConfirmation = page.getByLabel("비밀번호 확인", { exact: true });
    const strengthMeter = page.getByRole("meter", { name: "비밀번호 강도" });
    for (const [value, strength] of [["", 0], ["한글abc", 1], ["한글abc1", 2], ["한글abc1!", 3], ["한글abc1 ", 2]]) {
      await signupPassword.fill(value);
      assert.equal(await strengthMeter.getAttribute("aria-valuenow"), String(strength));
    }
    await signupConfirmation.fill("다른비밀번호1!");
    await signupConfirmation.blur();
    const compositionError = page.getByText("영문 또는 한글, 숫자, 특수문자를 모두 포함해 주세요.");
    const mismatchError = page.getByText("비밀번호가 일치하지 않습니다.");
    assert.equal(await compositionError.count(), 0);
    assert.equal(await mismatchError.count(), 0);
    await button("회원가입 하기").click();
    await compositionError.waitFor();
    await mismatchError.waitFor();
    await signupPassword.fill("한글1!");
    assert.equal(await strengthMeter.getAttribute("aria-valuenow"), "3");
    const lengthError = page.getByText("비밀번호를 6~20자로 입력해 주세요.");
    assert.equal(await lengthError.count(), 0);
    await button("회원가입 하기").click();
    await lengthError.waitFor();
    const fillPassword = async () => {
      await page.getByLabel("인증번호", { exact: true }).fill("012345");
      await page.getByLabel("비밀번호", { exact: true }).fill("test123!");
      await page.getByLabel("비밀번호 확인", { exact: true }).fill("test123!");
    };
    await fillPassword();
    assert.equal(await button("개인정보 안내 보기").count(), 0);
    await button("서비스 이용약관에 동의").click();
    await button("동의합니다", modal).click();
    await button("개인정보 수집 및 이용에 동의").click();
    await button("동의합니다", modal).click();
    await button("회원가입 하기").click();
    await page.getByText("가입 필수 동의 항목 세 가지에 모두 동의해 주세요.").waitFor();
    await button("파손·분실 변상 기준에 동의").click();
    await modal.getByRole("heading", { name: "2. 파손·분실 시 변상 원칙" }).waitFor();
    await button("동의합니다", modal).click();
    const code = page.getByLabel("인증번호", { exact: true });
    for (const [value, status, message] of [
      ["001111", 400, "인증코드가 올바르지 않거나 만료되었습니다."],
      ["401000", 401, "회원가입 인증을 완료하지 못했어요. 인증코드를 다시 확인해 주세요."],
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
    await button("인증번호 받기").click();
    await fillPassword();
    await button("비밀번호 바꾸기").click();
    await page.getByText("비밀번호 찾기 완료").waitFor();
    await page.goto(origin + "/login");
    const documentsBeforeLogin = documentNavigations;
    let releaseSlots;
    const holdSlots = new Promise(resolve => { releaseSlots = resolve; });
    let releaseRental;
    const holdRental = new Promise(resolve => { releaseRental = resolve; });
    await page.route("**/api/umbrella/slots", async route => { await holdSlots; await route.continue(); });
    await page.route("**/api/umbrella/me", async route => { await holdRental; await route.continue(); });
    await login("s00000@gsm.hs.kr");
    try {
      await page.getByRole("heading", { name: "현재 대여 가능" }).waitFor();
      // The server-provided rental state remains visible while browser reads are held.
      await page.getByText("우산 대여가 가능해요!").waitFor();
      await page.locator(".standard-weather strong").filter({ hasText: "10" }).waitFor();
      assert.equal(documentNavigations, documentsBeforeLogin, "로그인 이동은 클라이언트 라우팅을 사용해야 합니다.");
      releaseRental();
      await page.locator(".standard-weather strong").filter({ hasText: "10" }).waitFor();
    } finally {
      releaseRental();
      releaseSlots();
    }
    await page.unrouteAll({ behavior: "wait" });
    await page.getByRole("heading", { name: "우산 목록" }).waitFor();
    const serverHome = await page.request.get(origin + "/main");
    assert.equal(serverHome.status(), 200);
    const homeHtml = await serverHome.text();
    assert.match(homeHtml, /현재 날씨/, "첫 HTML에 서버 날씨가 포함되어야 합니다.");
    assert.equal(await page.locator(".standard-weather-details").getByText(/강수량/).count(), 0);
    assert.match(homeHtml, /우산 대여가 가능해요!/, "첫 HTML에 대여 상태가 포함되어야 합니다.");
    await snapshot("standard-main");
    const cloud = page.locator(".reference-clouds i").first();
    const stageTrack = page.locator(".standard-stage-track");
    assert.equal(await cloud.evaluate(el => getComputedStyle(el).animationName), "cloud-drift");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await cloud.evaluate(el => getComputedStyle(el).animationName), "none");
    assert.equal(await stageTrack.evaluate(el => getComputedStyle(el).transitionDuration), "0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const inventory = page.locator(".standard-inventory");
    const header = page.locator(".student-compact-header");
    const headerTop = await header.evaluate(el => el.getBoundingClientRect().top);
    const alertLink = header.getByRole("link", { name: /알림 내역/ });
    assert.equal(await alertLink.getAttribute("href"), "/mypage?tab=alerts");
    assert.equal(await alertLink.innerText(), "알림");
    assert.equal(await alertLink.locator("svg").count(), 1);
    assert.equal(await header.evaluate(el => getComputedStyle(el).boxShadow), "none");
    assert.equal(await header.getByRole("button", { name: "문의하기" }).count(), 1);
    assert.equal(await header.getByRole("link", { name: "마이페이지로 이동" }).count(), 1);
    assert.equal(await header.getByRole("button", { name: "로그아웃" }).count(), 0);
    assert.ok(await inventory.evaluate(el => el.getBoundingClientRect().top >= innerHeight - 2));
    // The weather selector is only rendered on the first screen.
    const weatherPreview = page.getByRole("group", { name: "테스트 날씨" });
    for (const [label, kind] of [["맑음", "sunny"], ["흐림", "cloudy"], ["비", "rain"], ["눈", "snow"]]) {
      await button(label, weatherPreview).click();
      assert.equal(await page.locator(".standard-sections").getAttribute("data-weather"), kind);
      const particles = page.locator(".standard-atmosphere");
      assert.equal(await particles.count(), kind === "rain" || kind === "snow" ? 1 : 0);
      if (kind === "rain" || kind === "snow") {
        assert.equal(await particles.getAttribute("data-particles"), kind === "rain" ? "110" : "180");
        assert.equal(await particles.locator(".precipitation-layer").count(), 1);
        assert.equal(await particles.locator(".precipitation-layer").first().evaluate(el => getComputedStyle(el).animationName), "precipitation-fall");
      }
      if (kind === "snow") {
        assert.equal(await page.locator(".reference-clouds i").count(), 5);
        assert.equal(await page.locator(".reference-cloud-passage, .student-cloud-bank").count(), 0);
        assert.equal(await page.locator(".reference-canopy i").count(), 3);
      }
    }
    await button("실제", weatherPreview).click();
    await page.mouse.move(450, 350);
    await page.mouse.wheel(0, 32);
    await page.waitForFunction(() => document.querySelector(".standard-sections").dataset.screen === "1");
    await page.waitForFunction(() => document.querySelector(".standard-stage-track").getAnimations()
      .some(animation => animation.transitionProperty === "transform"));
    await page.waitForFunction(() => Math.abs(document.querySelector(".standard-inventory").getBoundingClientRect().top - document.querySelector(".student-compact-header").getBoundingClientRect().bottom) <= 3);
    await page.waitForFunction(() => document.querySelector(".standard-inventory").getBoundingClientRect().bottom >= innerHeight - 2);
    assert.equal(await header.evaluate(el => el.getBoundingClientRect().top), headerTop);
    await snapshot("standard-inventory");
    const dots = page.getByRole("navigation", { name: "학생 메인 화면 전환" });
    assert.equal(await dots.getByRole("button").count(), 2);
    assert.equal(await button("우산 목록 보기", dots).getAttribute("aria-current"), "page");
    await page.mouse.wheel(0, 120);
    assert.equal(await page.locator(".standard-sections").getAttribute("data-screen"), "1");
    assert.ok(await inventory.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
    await button("대여 현황", dots).click();
    await page.waitForFunction(() => document.querySelector(".standard-stage-track").getAnimations()
      .some(animation => animation.transitionProperty === "transform"));
    await page.waitForFunction(() => Math.abs(document.querySelector(".standard-sky-page").getBoundingClientRect().top - document.querySelector(".student-compact-header").getBoundingClientRect().bottom) <= 3);
    const inventoryJump = page.locator(".standard-inventory-jump");
    assert.equal(await inventoryJump.locator("svg[aria-hidden='true']").count(), 1);
    await inventoryJump.focus();
    await inventoryJump.press("Enter");
    await page.waitForFunction(() => document.activeElement?.textContent === "우산 목록");
    await button("대여 현황", dots).focus();
    await button("대여 현황", dots).press("Enter");
    await page.waitForFunction(() => document.activeElement?.textContent === "현재 대여 가능");
    await inventoryJump.click();
    assert.equal(await page.locator(".standard-sections").getAttribute("data-screen"), "1");
    await button("대여 현황", dots).click();
    await button("우산 대여하기").click();
    await page.waitForFunction(() => Math.abs(document.querySelector(".standard-inventory").getBoundingClientRect().top - document.querySelector(".student-compact-header").getBoundingClientRect().bottom) <= 3);
    assert.equal(await modal.count(), 0);
    const firstRentButton = page.getByRole("button", { name: "우산 #01 대여하기", exact: true });
    const rentColor = await firstRentButton.evaluate(element => getComputedStyle(element).backgroundColor);
    await firstRentButton.click();
    await modal.getByRole("heading", { name: "우산 대여" }).waitFor();
    assert.equal(rentColor, "rgb(93, 174, 234)");
    assert.equal(await button("대여하기", modal).evaluate(element => getComputedStyle(element).backgroundColor), rentColor);
    await button("취소", modal).click();
    assert.equal(await inventory.getByRole("button", { name: "고장·빈 칸 신고" }).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    const scrollable = await inventory.evaluate(el => el.scrollHeight > el.clientHeight + 1);
    await inventory.evaluate(target => {
      const start = new Touch({ identifier: 1, target, clientX: 190, clientY: 260 });
      const end = new Touch({ identifier: 1, target, clientX: 190, clientY: 400 });
      target.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [start] }));
      target.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [end] }));
    });
    if (scrollable) {
      // A scrollable list consumes the gesture. Use the screen selector to leave it.
      assert.equal(await page.locator(".standard-sections").getAttribute("data-screen"), "1");
      await button("대여 현황", dots).click();
    }
    await page.waitForFunction(() => document.querySelector(".standard-sections").dataset.screen === "0" &&
      document.querySelector(".standard-stage-track").getAnimations().some(animation => animation.transitionProperty === "transform"));
    await page.setViewportSize({ width: 1440, height: 1024 });
    let weatherReading = { weather_code: 61, temperature_2m: 12, precipitation: 0 };
    const weatherPath = "**/api/weather";
    await page.route(weatherPath, route => route.fulfill({ json: weatherReading }));
    // The first weather value is rendered on the server. Advance the browser
    // clock to exercise the client refresh independently of the server cache.
    await page.clock.install();
    for (const [code, kind] of [[61, "rain"], [73, "snow"]]) {
      const counts = [];
      for (const precipitation of [0, 0.2, 6]) {
        weatherReading = { weather_code: code, temperature_2m: 12, precipitation };
        await page.clock.fastForward(600_001);
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        const scene = page.locator(`.standard-sections[data-weather="${kind}"]`);
        await scene.waitFor();
        const precipitationLabel = scene.locator(".standard-weather-details").getByText(/강수량/);
        if (precipitation > 0) {
          await scene.getByText(`강수량 ${precipitation} mm`, { exact: true }).waitFor({ state: "attached" });
        } else {
          await precipitationLabel.waitFor({ state: "detached" });
        }
        const atmosphere = scene.locator(".standard-atmosphere");
        counts.push(await atmosphere.count() ? Number(await atmosphere.getAttribute("data-particles")) : 0);
      }
      assert.equal(counts[0], 0);
      assert.ok(counts[1] > 0 && counts[2] > counts[1], `${kind} density must increase with precipitation`);
    }
    await page.unroute(weatherPath);
    await page.clock.fastForward(600_001);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.locator('.standard-sections[data-weather="cloudy"]').waitFor();
    await page.clock.resume();
    await link("마이페이지로 이동").click();
    await selectTheme("두더지 테마");
    await link("메인으로").click();
    await page.getByRole("group", { name: "우산 칸 목록" }).waitFor();
    await page.locator('.student-scene[data-weather="cloudy"]').waitFor();
    await page.locator(".mole-cloud-nav .mole-cloud-brand").waitFor();
    const homeBrand = await page.locator(".mole-cloud-brand").boundingBox();
    const lockedHole = page.getByRole("button", { name: "두더지 04 잠깐 굴을 비웠어요." });
    assert.equal(await lockedHole.locator(".mole-boards i").count(), 2);
    assert.equal(await page.getByRole("button", { name: /두더지 03/ }).locator(".mole-boards").count(), 0);
    await page.getByRole("heading", { name: "우산 대여 현황" }).waitFor();
    await lockedHole.click();
    await modal.getByText("손잡이 교체 중").waitFor();
    await button("닫기", modal).click();
    await page.getByRole("button", { name: "두더지 03 우산 들고 외출 중!" }).waitFor();
    assert.equal(await page.getByText("우산 들고 외출 중!").count(), 0);
    await snapshot("main");
    let doorClosing = false;
    let closesAt = null;
    const slotPath = "**/api/umbrella/slots";
    await page.route(slotPath, async route => {
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      const slots = await response.json();
      return route.fulfill({ response, json: slots.map(slot =>
        slot.deviceId === 1 ? { ...slot, closing: doorClosing, closesAt } : slot) });
    });
    testingExpiry = true;
    await page.context().clearCookies({ name: "rentrella-access" });
    await page.reload();
    await page.getByRole("group", { name: "우산 칸 목록" }).waitFor();
    assert.equal(refreshCount, 1, "concurrent requests must share one refresh");
    testingExpiry = false;
    await button("문의하기").click();
    assert.equal(await modal.getByRole("button", { name: "고장·빈 칸 신고" }).count(), 0);
    await modal.getByLabel("문의 내용").fill("이용 방법 문의 테스트");
    await button("문의 제출하기", modal).click();
    const inquiryToast = page.getByRole("status").filter({ hasText: /문의를 접수했어요/ });
    await inquiryToast.waitFor();
    assert.equal(await inquiryToast.evaluate(toast => getComputedStyle(toast).backgroundColor), "rgb(255, 249, 237)");
    const readyHole = page.getByRole("button", { name: "두더지 01 대여하기", exact: true });
    await readyHole.hover();
    await page.locator(".worm-pointer").waitFor();
    await page.waitForFunction(() => document.querySelector(".station-grid .mole-art:has(.mole-character)")?.style.getPropertyValue("--look-x"));
    await readyHole.click();
    await modal.getByRole("heading", { name: "두더지 01의 우산을 빌리겠습니까?" }).waitFor();
    await modal.getByRole("heading", { name: "두더지 01의 우산을 빌리겠습니까?" }).hover();
    await modal.locator(".worm-pointer").waitFor();
    await page.waitForFunction(() => document.querySelector("dialog .mole-art")?.style.getPropertyValue("--look-y"));
    const portrait = modal.getByRole("button", { name: "두더지 01 우산 펼치기" });
    await portrait.click();
    assert.equal(await portrait.getAttribute("aria-pressed"), "true");
    await modal.getByText("짜잔!", { exact: true }).waitFor();
    await button("대여하기", modal).click();
    const openingDoor = page.locator(".station-slot").filter({ hasText: "우산함이 열리는 중입니다" });
    await openingDoor.waitFor();
    assert.equal(await openingDoor.isDisabled(), true);
    closesAt = new Date((await page.evaluate(() => Date.now())) + 5000).toISOString();
    doorClosing = true;
    await page.getByRole("timer").filter({ hasText: /자동 닫힘까지 \d+초/ }).waitFor();
    const closingDoor = page.locator(".station-slot").filter({ hasText: "우산함이 닫히는 중입니다" });
    await closingDoor.waitFor();
    assert.equal(await closingDoor.isDisabled(), true);
    doorClosing = false;
    closesAt = null;
    const myHole = page.getByRole("button", { name: "두더지 01 반납하기", exact: true });
    await myHole.locator(".mole-planted").waitFor();
    assert.equal(await page.locator(".mole-planted").count(), 1);
    await myHole.hover();
    await page.locator(".worm-pointer").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".station-grid").getAttribute("data-worm-active"), null);
    assert.equal(await page.locator('.station-grid .mole-art[style*="--look-x"]').count(), 0);
    for (const viewport of [{ width: 1366, height: 650 }, { width: 375, height: 667 }, { width: 1440, height: 1024 }]) {
      await page.setViewportSize(viewport);
      const layout = await page.evaluate(() => ({
        page: document.documentElement.scrollHeight - innerHeight,
        gap: document.querySelector(".mole-field").getBoundingClientRect().top - document.querySelector(".mole-rental-summary").getBoundingClientRect().bottom,
      }));
      assert.ok(layout.page <= 1, `두더지 홈은 ${viewport.width}×${viewport.height} 한 화면에 들어와야 합니다.`);
      assert.ok(layout.gap > 0, "대여 현황 구름은 하늘에 있어야 합니다.");
    }
    await snapshot("renting");
    await button("문의하기").click();
    await modal.getByRole("heading", { name: "문의하기" }).waitFor();
    assert.equal(await button("분실 신고", modal).count(), 0);
    await button("닫기", modal).click();
    const moleSlot = page.locator(".station-slot-wrap").filter({
      has: page.getByRole("button", { name: "두더지 01 반납하기", exact: true }),
    });
    assert.equal(await page.getByRole("group", { name: "우산 칸 목록" }).getByRole("button", { name: "분실 신고", exact: true }).count(), 1);
    for (const [category, description] of [["UMBRELLA", "우산 분실"], ["KEY", "열쇠 분실"]]) {
      assert.equal(await button("분실 신고", moleSlot).evaluate(el => getComputedStyle(el).backgroundColor), "rgb(217, 45, 32)");
      await button("분실 신고", moleSlot).click();
      assert.equal(await modal.locator("textarea").count(), 0);
      assert.equal(await button("분실 신고하기", modal).isDisabled(), true);
      await modal.getByRole("radio", { name: description }).check();
      const submitted = page.waitForRequest(request => request.method() === "POST" &&
        request.url().endsWith("/api/umbrella/loss-reports"));
      await button("분실 신고하기", modal).click();
      assert.deepEqual((await submitted).postDataJSON(), { rentalId: 1, category, description });
      await page.getByText("분실 신고를 접수했어요.").waitFor();
    }
    await page.getByRole("button", { name: "두더지 01 반납하기", exact: true }).click();
    await button("반납하기", modal).click();
    await openingDoor.waitFor();
    closesAt = new Date(Date.now() - 1000).toISOString();
    doorClosing = true;
    await closingDoor.waitFor();
    assert.equal(await closingDoor.isDisabled(), true);
    doorClosing = false;
    closesAt = null;
    await readyHole.hover();
    await page.unroute(slotPath);
    await page.locator(".worm-pointer").waitFor();
    await page.getByRole("group", { name: "우산 칸 목록" }).waitFor();
    const preparedProfile = page.waitForResponse(res => res.url().endsWith("/api/profile") && res.ok());
    await link("마이페이지로 이동").hover();
    await (await preparedProfile).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const accountReads = [];
    const trackAccountReads = request => {
      if (["/api/profile", "/api/umbrella/me"].includes(new URL(request.url()).pathname)) accountReads.push(request.url());
    };
    page.on("request", trackAccountReads);
    await page.evaluate(() => {
      let start;
      document.addEventListener("click", () => { start = performance.now(); }, { capture: true, once: true });
      const observer = new MutationObserver(() => {
        if (start !== undefined && [...document.querySelectorAll("h2")].some(el => el.textContent === "인증된 계정 정보")) {
          window.accountNavigationMs = Math.round(performance.now() - start);
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await link("마이페이지로 이동").click();
    await page.getByText("인증된 계정 정보").waitFor();
    console.log("Prepared account navigation:", await page.evaluate(() => window.accountNavigationMs), "ms");
    page.off("request", trackAccountReads);
    assert.deepEqual(accountReads, [], "미리 준비한 계정 정보를 이동 시 다시 요청하면 안 됩니다.");
    assert.equal(await link("메인으로").getAttribute("href"), "/main");
    assert.equal(await button("두더지 테마").getAttribute("aria-pressed"), "true");
    await page.locator("[data-id-card] .account-profile .burrow-emblem").waitFor();
    const wormOn = await page.locator(".account-return").count() > 0;
    await page.locator(".account-information").hover();
    await page.locator(".worm-pointer").waitFor({ state: wormOn ? "visible" : "hidden" });
    assert.equal(await page.locator('[data-id-card] .mole-art[style*="--look-x"]').count(), wormOn ? 1 : 0);
    const brandBox = await page.locator(".app-header .mole-cloud-brand").boundingBox();
    assert.deepEqual([brandBox.width, brandBox.height], [homeBrand.width, homeBrand.height], "홈과 마이페이지의 로고가 같아야 합니다.");
    assert.equal(await page.locator(".account-card").first().evaluate(card => getComputedStyle(card).backgroundColor), "rgb(255, 249, 237)");
    assert.equal(await link("마이페이지로 이동").count(), 0);
    assert.equal(await page.locator(".account-information dt").filter({ hasText: "비밀번호" }).count(), 0);
    await button("회원 탈퇴").click();
    await modal.getByLabel("비밀번호 확인").fill("test123!");
    assert.equal(await button("탈퇴하기", modal).isEnabled(), true);
    await button("취소", modal).click();
    await modal.waitFor({ state: "hidden" });
    for (const viewport of [{ width: 1280, height: 720 }, { width: 375, height: 812 }]) {
      await page.setViewportSize(viewport);
      assert.ok(await page.locator(".account-page").evaluate(el => el.scrollHeight <= el.clientHeight + 1),
        `Account settings must fit at ${viewport.width}×${viewport.height}`);
    }
    await page.setViewportSize({ width: 900, height: 640 });
    assert.ok(await page.locator("[data-id-card]").evaluate(card => card.scrollHeight <= card.clientHeight + 1), "낮은 화면에서 학생증이 잘리면 안 됩니다.");
    await page.setViewportSize({ width: 1440, height: 1024 });
    await snapshot("account");
    {
      let releaseRental;
      const rentalHeld = new Promise(resolve => { releaseRental = resolve; });
      const rentalPath = "**/api/umbrella/me";
      const holdRental = async route => { await rentalHeld; await route.continue(); };
      await page.route(rentalPath, holdRental);
      try {
        await page.reload();
        await page.getByRole("heading", { name: "인증된 계정 정보" }).waitFor();
        await page.getByText("대여 상태를 확인하고 있어요.").waitFor();
      } finally {
        releaseRental();
      }
      await page.getByText("대여 상태를 확인하고 있어요.").waitFor({ state: "hidden" });
      await page.unroute(rentalPath, holdRental);
    }
    let releaseReports;
    const reportsHeld = new Promise(resolve => { releaseReports = resolve; });
    const holdReports = async route => { await reportsHeld; await route.continue(); };
    await page.route("**/umbrella/loss-reports/me", holdReports);
    try {
      await button("문의·신고 내역").click();
      await page.getByText("이용 방법 문의 테스트").waitFor();
    } finally {
      releaseReports();
    }
    await page.getByText(/열쇠 분실 ·/).waitFor();
    await page.getByText(/우산 분실 ·/).waitFor();
    await page.unroute("**/umbrella/loss-reports/me", holdReports);
    const historyCardStyle = await page.locator(".account-history-item").first().evaluate(el => {
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.borderTopColor, style.borderTopWidth];
    });
    assert.deepEqual(historyCardStyle, ["rgb(243, 237, 220)", "rgb(215, 207, 184)", "1px"]);
    await snapshot("history");
    await button("문의하기").click();
    await modal.waitFor();
    await snapshot("inquiry");
    await button("닫기", modal).click();
    const notificationSwitch = page.getByRole("switch", { name: "알림 받기" });
    for (const checked of [false, true]) {
      await notificationSwitch.click();
      await page.getByRole("switch", { name: "알림 받기", checked }).waitFor();
      await page.getByText(checked ? "알림을 켰어요." : "알림을 껐어요.").waitFor();
      assert.equal(await modal.count(), 0);
    }
    await button("알림 내역").click();
    assert.deepEqual(await page.locator(".account-section-body").evaluate(el => {
      const style = getComputedStyle(el);
      return [style.borderTopLeftRadius, style.overflowY, style.animationName];
    }), ["0px", "auto", "none"]);
    assert.equal(await page.locator(".account-tab-indicator").isVisible(), false);
    assert.ok(await page.evaluate(() => document.querySelector('.account-tabs [aria-pressed="true"]').getBoundingClientRect().bottom
      >= document.querySelector(".account-section-body").getBoundingClientRect().top), "탭과 내용 사이에 틈이 없어야 합니다.");
    const unreadCards = page.locator(".account-section-body article").filter({ hasText: "안 읽음" });
    await unreadCards.filter({ hasText: "우산 반납이 처리되었습니다." }).waitFor();
    await snapshot("alerts");
    const readRequests = [];
    const captureRead = request => {
      if (request.method() === "PATCH" && /\/api\/alarm\/(?:\d+\/)?read$/.test(request.url())) readRequests.push(request.url());
    };
    page.on("request", captureRead);
    await button("계정 정보 및 설정").click();
    await page.locator(".account-unread-dot").waitFor();
    await button("알림 내역").click();
    const returnedCard = unreadCards.filter({ hasText: "우산 반납이 처리되었습니다." });
    await returnedCard.waitFor();
    assert.deepEqual(readRequests, [], "탭 이동은 읽음 요청을 보내면 안 됩니다.");

    assert.equal(await returnedCard.evaluate(card => getComputedStyle(card).backgroundColor), "rgb(255, 253, 247)");
    const individual = page.waitForResponse(response => response.url().endsWith("/api/alarm/5/read") && response.request().method() === "PATCH");
    await returnedCard.click({ position: { x: 12, y: 12 } });
    assert.equal((await individual).status(), 204);
    await returnedCard.waitFor({ state: "hidden" });
    const readCard = page.locator(".account-section-body article").filter({ hasText: "우산 반납이 처리되었습니다." });
    assert.equal(await readCard.evaluate(card => getComputedStyle(card).backgroundColor), "rgb(243, 237, 220)");
    await unreadCards.filter({ hasText: "우산함 점검 안내" }).waitFor();

    const bulk = page.waitForResponse(response => response.url().endsWith("/api/alarm/read") && response.request().method() === "PATCH");
    await button("모두 읽기").click();
    assert.equal((await bulk).status(), 204);
    await page.getByText("미확인 0개").waitFor();
    await page.locator(".account-section-body article").filter({ hasText: "우산 반납이 처리되었습니다." }).waitFor();
    page.off("request", captureRead);

    addAlarm({ id: 899, type: "ADMIN_MESSAGE", message: "읽음 저장 뒤 도착한 알림", createdAt: new Date().toISOString(), read: false });
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByText("미확인 1개").waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-alerts");
    const deletePath = "**/api/alarm/read";
    const rejectDelete = route => route.fulfill({ status: 500, json: { message: "삭제 실패" } });
    rejectingDelete = true;
    await page.route(deletePath, rejectDelete);
    await button("읽은 알림 전체 삭제").click();
    const rejectedDelete = page.waitForResponse(response => response.url().endsWith("/api/alarm/read") && response.status() === 500);
    await button("삭제", modal).click();
    await rejectedDelete;
    await readCard.waitFor();
    await page.unroute(deletePath, rejectDelete);
    rejectingDelete = false;

    let releaseDelete;
    const delayDelete = new Promise(resolve => { releaseDelete = resolve; });
    const holdDelete = async route => { await delayDelete; await route.continue(); };
    await page.route(deletePath, holdDelete);
    await button("읽은 알림 전체 삭제").click();
    const completedDelete = page.waitForResponse(response => response.url().endsWith("/api/alarm/read") && response.status() === 204);
    try {
      await button("삭제", modal).click();
      await page.getByText("전체 알림 1개").waitFor();
    } finally {
      releaseDelete();
    }
    await completedDelete;
    await page.unroute(deletePath, holdDelete);
    await page.getByText("읽음 저장 뒤 도착한 알림", { exact: true }).first().waitFor();
    const answeredAt = new Date().toISOString();
    const newAlarm = { id: 900, type: "INQUIRY_ANSWERED", message: "문의에 새 답변이 도착했어요.", createdAt: answeredAt, read: false };
    const receiveInquiry = route => route.fulfill({ json: [
      { id: 901, content: "테스트 문의", createdAt: answeredAt, answer: "테스트 답변", answeredAt, completed: false },
    ] });
    addAlarm(newAlarm);
    await page.route("**/api/inquiry/me", receiveInquiry);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByRole("status").filter({ hasText: newAlarm.message }).waitFor();
    const receipt = page.locator(".account-section-body article").filter({ hasText: "문의가 등록되었습니다." });
    await receipt.getByText("테스트 문의", { exact: true }).waitFor();
    assert.equal(await receipt.getByText("테스트 답변", { exact: true }).count(), 0);
    await button("문의 내역 보기", receipt).waitFor();
    assert.equal(await receipt.evaluate(card => getComputedStyle(card).backgroundColor), "rgb(255, 253, 247)");
    await receipt.click({ position: { x: 12, y: 12 } });
    await receipt.getByText("읽음", { exact: true }).waitFor();
    assert.equal(await receipt.evaluate(card => getComputedStyle(card).backgroundColor), "rgb(243, 237, 220)");
    await button("문의 답변 보기").click();
    const highlightedInquiry = page.locator('[data-highlight="true"]');
    await highlightedInquiry.getByRole("heading", { name: "내 문의" }).waitFor();
    await highlightedInquiry.getByRole("heading", { name: "관리자 답변" }).waitFor();
    await highlightedInquiry.getByText(/테스트 답변/).waitFor();
    await highlightedInquiry.evaluate(async card => {
      const animation = card.getAnimations().find(item => item.animationName === "account-inquiry-highlight");
      if (animation) await animation.finished;
    });
    assert.equal(await highlightedInquiry.evaluate(card => getComputedStyle(card).borderTopColor), historyCardStyle[1]);
    await page.unroute("**/api/inquiry/me", receiveInquiry);
    await button("계정 정보 및 설정").click();
      await link("비밀번호 변경").click();
      await page.getByRole("heading", { name: "비밀번호 변경" }).waitFor();
      assert.equal(await page.locator(".auth-form").evaluate(form => getComputedStyle(form).backgroundColor), "rgb(255, 249, 237)");
      await page.getByLabel("이메일", { exact: true }).waitFor();
      assert.equal(await page.getByLabel("이메일", { exact: true }).inputValue(), "s00000@gsm.hs.kr");
      assert.equal(await page.getByLabel("이메일", { exact: true }).getAttribute("readonly"), "");
      assert.equal(await link("설정으로 돌아가기").getAttribute("href"), "/mypage");
      assert.equal(await link("로그인으로 돌아가기").count(), 0);
      await link("설정으로 돌아가기").click();
      await page.getByText("인증된 계정 정보").waitFor();
    await selectTheme("두더지 테마");
    await link("메인으로").click();
    await page.getByRole("group", { name: "우산 칸 목록" }).waitFor();
    await snapshot("mobile-main");
    await link("마이페이지로 이동").click();
    const otherTab = await page.context().newPage();
    await otherTab.goto(origin + "/mypage");
    await otherTab.getByText("인증된 계정 정보").waitFor();
    await button("로그아웃").click();
    await button("로그아웃", modal).click();
    await page.waitForURL("**/login");
    await otherTab.waitForURL("**/login");
    await otherTab.close();
    assert.equal(await page.locator(".auth-form").evaluate(form => getComputedStyle(form).backgroundColor), "rgb(255, 249, 237)");
    await page.locator(".burrow-entrance").waitFor();
    assert.ok((await page.request.get(origin + "/design/burrow-entrance.webp")).ok());
    await snapshot("mobile-login");
    await page.setViewportSize({ width: 1440, height: 1024 });
    let releaseAdminReports;
    const adminReportsHeld = new Promise(resolve => { releaseAdminReports = resolve; });
    const holdAdminReports = async route => { await adminReportsHeld; await route.continue(); };
    await page.route("**/api/admin/umbrella/loss-reports", holdAdminReports);
    const adminReportResponse = page.waitForResponse(res => res.url().endsWith("/api/admin/umbrella/loss-reports"));
    try {
      await login("admin@example.com");
      await page.getByText("우산 대여 관리자 페이지").waitFor();
      await page.getByText("대여 학생 목록 및 대여 기간").waitFor();
      assert.equal(await page.locator(".admin-sidebar").evaluate(sidebar => getComputedStyle(sidebar).backgroundColor), "rgb(255, 249, 237)");
      await button("문의 관리").click();
      await page.getByText("이용 방법 문의 테스트").waitFor();
      await button("대시보드").click();
    } finally {
      releaseAdminReports();
    }
    await (await adminReportResponse).finished();
    await page.unroute("**/api/admin/umbrella/loss-reports", holdAdminReports);
    const badge = (tab, count) => button(tab).getByText(String(count), { exact: true });
    await badge("문의 관리", 1).waitFor();
    await badge("분실 신고", 2).waitFor();
    await snapshot("admin");
    const recipient = modal.getByRole("combobox", { name: "받는 학생" });
    const sendMessage = button("수동 메시지 전송", modal);
    const compose = page.getByRole("button", { name: /^수동 메시지 전송/ }).first();
    const messageRequest = () => page.waitForRequest(req =>
      req.method() === "POST" && req.url().endsWith("/api/admin/message"));
    await page.route("**/api/admin/students", route => route.abort(), { times: 1 });
    await compose.click();
    await button("다시 시도", modal).waitFor();
    assert.equal(await sendMessage.isDisabled(), true);
    assert.equal(await modal.locator('input[name="userId"]').count(), 0);
    await modal.getByLabel("메시지").fill("우산 반납 안내입니다.");
    await page.route("**/api/admin/students", route => route.fulfill({ json: [] }), { times: 1 });
    await button("다시 시도", modal).click();
    await modal.getByText(/학생 정보를 동기화해 주세요/).waitFor();
    assert.equal(await sendMessage.isDisabled(), true);
    await button("다시 시도", modal).click();
    await recipient.locator('option[value="27"]').waitFor({ state: "attached" });
    assert.equal(await recipient.inputValue(), "");
    assert.equal(await sendMessage.isDisabled(), true);
    assert.equal(await recipient.getByRole("option", { name: "3104 · 김하늘 (미가입)" }).count(), 1);
    await recipient.selectOption({ label: "1203 · 김하늘" });
    await snapshot("message-recipient");
    const selectedMessage = messageRequest();
    await confirmOperation("수동 메시지 전송");
    assert.deepEqual((await selectedMessage).postDataJSON(), { userId: 27, text: "우산 반납 안내입니다." });
    await button("작성").click();
    await recipient.locator('option[value="1"]').waitFor({ state: "attached" });
    assert.equal(await recipient.inputValue(), "1");
    assert.match(await modal.getByLabel("메시지").inputValue(), /반납 시간이/);
    await button("취소", modal).click();
    const lockPanel = page.getByRole("region", { name: "우산 칸 잠금 관리" });
    const lockCount = count => lockPanel.getByText("잠김 " + count + "칸", { exact: true }).waitFor();
    async function applyBulkLock(locked) {
      const label = locked ? "전체 잠금" : "전체 해제";
      await button(label, lockPanel).click();
      if (!locked) await modal.getByText(/고장이나 점검/).waitFor();
      const request = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith("/api/admin/lock/all"));
      await button(label, modal).click();
      assert.deepEqual((await request).postDataJSON(), { locked });
      await modal.waitFor({ state: "hidden" });
      await lockCount(locked ? 11 : 0);
      await lockPanel.getByText("대여 중 1칸", { exact: true }).waitFor();
    }
    await lockCount(1);
    await applyBulkLock(true);
    await lockPanel.getByText("대여 가능 0칸").waitFor();
    await snapshot("dashboard-locked");
    await applyBulkLock(false);
    await lockPanel.getByText("대여 가능 11칸").waitFor();
    // A rented slot may have a pending lock even if no slot is visibly locked.
    assert.equal(await button("전체 해제", lockPanel).isEnabled(), true);
    await page.route("**/api/umbrella/slots", route => route.abort(), { times: 1 });
    await button("새로고침").click();
    await lockPanel.getByRole("alert").waitFor();
    assert.equal(await button("전체 해제", lockPanel).isDisabled(), true);
    assert.equal(await button("전체 잠금", lockPanel).isDisabled(), true);
    await button("다시 확인", lockPanel).click();
    await lockCount(0);
    await button("잠금 제어").click();
    const incoming = route => route.fulfill({ json: [3, 4].map(id => ({
      id, userId: 1, createdAt: new Date().toISOString(), content: "새 문의", completed: false,
    })) });
    await page.route("**/api/admin/inquiry", incoming);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await badge("문의 관리", 2).waitFor();
    await page.unroute("**/api/admin/inquiry", incoming);
    await button("새로고침").click();
    await badge("문의 관리", 1).waitFor();
    await page.getByText("반납 기한이 지났습니다.").waitFor();
    const firstSlot = page.getByRole("article").filter({ hasText: "우산 #01" });
    await button("잠금", firstSlot).click();
    await modal.getByLabel("잠금 사유").selectOption("MAINTENANCE");
    await modal.getByRole("textbox").fill("정기 점검 중입니다.");
    await button("잠금", modal).click();
    await firstSlot.getByText("정기 점검 중입니다.").waitFor();
    await lockCount(1);
    await button("잠금 해제", firstSlot).click();
    await button("잠금 해제", modal).click();
    await firstSlot.getByText("대여 가능합니다.").waitFor();
    await lockCount(0);
    const rentedSlot = page.getByRole("article").filter({ hasText: "우산 #03" });
    async function moveDoor(scope, opening, id = 3) {
      const label = opening ? "열기" : "닫기";
      const path = opening ? "/api/admin/open" : "/api/admin/close";
      await button(opening ? "강제 열기" : "강제 닫기", scope).click();
      await modal.getByText(`우산 #0${id}`, { exact: true }).waitFor();
      await modal.getByText(/대여 기록과 잠금 상태는 유지/).waitFor();
      const request = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith(path));
      await button("우산 칸 강제 " + label, modal).click();
      assert.deepEqual((await request).postDataJSON(), { deviceId: id });
      await modal.waitFor({ state: "hidden" });
      await page.getByText(`우산 #0${id} ` + label + " 요청을 보냈습니다.").first().waitFor();
    }
    async function release(scope, id = 3) {
      await button("관리 해제", scope).click();
      assert.ok(await button("관리 해제", modal).isDisabled());
      await modal.getByRole("checkbox", { name: "문이 닫힌 것을 확인했습니다." }).check();
      const request = page.waitForRequest(req => req.method() === "PATCH" && req.url().endsWith("/api/admin/release"));
      await button("관리 해제", modal).click();
      assert.deepEqual((await request).postDataJSON(), { deviceId: id });
      await modal.waitFor({ state: "hidden" });
      await page.getByText(`우산 #0${id} 관리를 해제했습니다.`).first().waitFor();
      await button("관리 해제", scope).waitFor({ state: "detached" });
    }
    await snapshot("admin-rented-unlocked");
    await moveDoor(rentedSlot, true);
    await rentedSlot.getByText("관리 중", { exact: true }).waitFor();
    await rentedSlot.getByText("대여 중", { exact: true }).waitFor();
    await moveDoor(firstSlot, true, 1);
    await lockPanel.getByText("관리 중 2칸", { exact: true }).waitFor();
    assert.equal(await button("잠금 해제", firstSlot).count(), 0);
    await lockCount(0);
    await snapshot("admin-managed");
    const pendingClose = async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.find(slot => slot.deviceId === 1).closing = true;
      await route.fulfill({ response, json });
    };
    await page.route("**/api/umbrella/slots", pendingClose);
    await moveDoor(firstSlot, false, 1);
    await firstSlot.getByText("문 닫기 완료를 기다리고 있습니다.").waitFor();
    assert.ok(await button("관리 해제", firstSlot).isDisabled());
    await page.unroute("**/api/umbrella/slots", pendingClose);
    await button("새로고침").click();
    await firstSlot.getByText("문 닫기 완료를 기다리고 있습니다.").waitFor({ state: "detached" });
    await release(firstSlot, 1);
    await firstSlot.getByText("대여 가능합니다.").waitFor();
    await moveDoor(rentedSlot, false);
    await release(rentedSlot);
    await button("즉시 잠금", rentedSlot).click();
    await modal.getByText(/학생이 반납할 수 없습니다/).waitFor();
    await modal.getByLabel("잠금 사유").selectOption("MAINTENANCE");
    await modal.getByRole("textbox").fill("안전 점검");
    const lockRequest = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/api/umbrella/slots/3/lock"));
    await button("즉시 잠금", modal).click();
    assert.deepEqual((await lockRequest).postDataJSON(), { reason: "MAINTENANCE", note: "안전 점검" });
    await rentedSlot.getByText("대여 중 · 잠김 · 점검 중").waitFor();
    await lockPanel.getByText("잠김 1칸 (대여 중 1칸 포함)").waitFor();
    await firstSlot.getByText("대여 가능합니다.").waitFor();
    await moveDoor(rentedSlot, false);
    await rentedSlot.getByText("관리 중", { exact: true }).waitFor();
    await rentedSlot.getByText("대여 중 · 잠김 · 점검 중").waitFor();
    await snapshot("admin-managed-locked");
    await release(rentedSlot);
    await button("새로고침").click();
    await button("잠금 해제", rentedSlot).waitFor();
    await snapshot("admin-door-controls");
    await button("잠금 해제", rentedSlot).click();
    await button("잠금 해제", modal).click();
    await rentedSlot.getByText("대여 중", { exact: true }).waitFor();
    await rentedSlot.getByText("반납 기한이 지났습니다.").waitFor();
    await applyBulkLock(true);
    await button("잠금 해제", firstSlot).waitFor();
    await button("전체 해제", lockPanel).click();
    await button("취소", modal).click();
    await lockCount(11);
    await page.setViewportSize({ width: 375, height: 812 });
    await snapshot("mobile-admin");
    await applyBulkLock(false);
    await button("잠금", firstSlot).waitFor();
    await button("대시보드").click();
    await lockCount(0);
    await snapshot("mobile-dashboard");
    await button("대여 학생").click();
    await page.getByRole("group", { name: "우산 #03 문 제어" }).scrollIntoViewIfNeeded();
    await snapshot("mobile-students");
    const activeRental = page.getByRole("row").filter({ has: page.getByRole("group", { name: "우산 #03 문 제어" }) });
    await button("즉시 잠금", activeRental).click();
    await button("즉시 잠금", modal).click();
    await button("잠금 해제", activeRental).waitFor();
    await moveDoor(page.getByRole("group", { name: "우산 #03 문 제어" }), false);
    await button("관리 해제", activeRental).waitFor();
    await button("잠금 해제", activeRental).click();
    await modal.getByText(/관리 중 상태는 유지/).waitFor();
    await button("잠금 해제", modal).click();
    await button("즉시 잠금", activeRental).waitFor();
    await activeRental.getByText("관리 중", { exact: true }).waitFor();
    await snapshot("mobile-managed-rental");
    await release(activeRental);
    await button("학생 정보 동기화").click();
    await button("학생 정보 동기화", modal).click();
    await page.getByText("학생 2명의 정보를 동기화했습니다.").waitFor();
    await button("메시지").click();
    await recipient.locator('option[value="1"]').waitFor({ state: "attached" });
    assert.equal(await recipient.inputValue(), "1");
    assert.equal(await recipient.locator("option:checked").innerText(), "2112 · 테스트");
    await modal.getByLabel("메시지").fill("반납 안내입니다.");
    await snapshot("mobile-message-recipient");
    const rentalMessage = messageRequest();
    await confirmOperation("수동 메시지 전송");
    assert.deepEqual((await rentalMessage).postDataJSON(), { userId: 1, text: "반납 안내입니다." });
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
    await page.getByText("우산 분실", { exact: true }).waitFor();
    let filteredReportRequests = 0;
    const countFilteredReportRequests = request => {
      const url = new URL(request.url());
      if (url.pathname === "/api/admin/umbrella/loss-reports" && url.searchParams.has("category")) {
        filteredReportRequests++;
      }
    };
    page.on("request", countFilteredReportRequests);
    await page.getByLabel("분실 유형").selectOption("KEY");
    await page.getByText("우산 분실", { exact: true }).waitFor({ state: "hidden" });
    await page.getByText("열쇠 분실", { exact: true }).waitFor();
    await page.getByText("테스트 · 2112 · s00000@gsm.hs.kr").waitFor();
    assert.equal(filteredReportRequests, 0, "받아둔 분실 신고 목록으로 즉시 필터링해야 합니다.");
    page.off("request", countFilteredReportRequests);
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
    await badge("분실 신고", 1).waitFor();
    assert.equal(await button("처리 상태 변경").count(), 0);
    await page.getByLabel("분실 유형").selectOption("UMBRELLA");
    await page.getByText("우산 분실", { exact: true }).waitFor();
    assert.equal(await page.getByText("열쇠 분실", { exact: true }).count(), 0);
    await button("문의 관리").click();
    await page.getByText("답변 대기", { exact: true }).waitFor();
    await button("답변하기").click();
    await modal.waitFor();
    await snapshot("mobile-answer");
    await modal.getByLabel("답변 내용").fill("확인했습니다.");
    await confirmOperation("문의 답변");
    await page.getByText("확인했습니다.").waitFor();
    await badge("문의 관리", 1).waitFor({ state: "hidden" });
    const answered = page.getByRole("article").filter({ hasText: "이용 방법 문의 테스트" });
    await answered.getByRole("heading", { name: "학생 문의" }).waitFor();
    await answered.getByRole("heading", { name: "관리자 답변" }).waitFor();
    await answered.getByText("답변 완료").waitFor();
    await snapshot("mobile-answered");
    await button("처리 완료").click();
    await confirmOperation("문의 완료");
    await button("처리 완료").waitFor({ state: "hidden" });
    await answered.getByText("처리 완료").waitFor();
    await answered.getByText("확인했습니다.").waitFor();
    await link("내 우산 대여·반납").click();
    await page.waitForURL("**/main");
    await page.locator(".student-scene").waitFor();
    await page.reload();
    await page.locator(".student-scene").waitFor();
    await link("마이페이지로 이동").click();
    await selectTheme("기본 테마");
    await button("알림 내역").click();
    await page.waitForFunction(() => {
      const tabs = document.querySelector(".account-tabs");
      return tabs?.getAttribute("data-active") === "1" &&
        new DOMMatrix(getComputedStyle(tabs.querySelector(".account-tab-indicator")).transform).m41 > 0;
    });
    assert.equal(await page.locator(".account-tab-indicator").evaluate(el => getComputedStyle(el).transitionProperty), "transform");
    await link("메인으로").click();
    await page.locator(".standard-sections").waitFor();
    await page.reload();
    await page.locator(".standard-sections").waitFor();
    await button("우산 대여하기").click();
    await button("우산 #01 대여하기").click();
    await button("대여하기", modal).click();
    await page.getByRole("heading", { name: "우산 #01 대여 중" }).waitFor();
    await page.getByText("남은 기간", { exact: true }).first().waitFor();
    // The server keeps reporting `opening` until the device answers, however long that takes.
    let door = { opening: true, closing: false, closesAt: null };
    const doorPaths = /\/api\/umbrella\/(me|slots)$/;
    const reportDoor = async route => {
      const response = await route.fetch();
      const json = await response.json();
      const own = Array.isArray(json) ? json.find(slot => slot.deviceId === 1) : json;
      Object.assign(own, door);
      await route.fulfill({ response, json });
    };
    await page.route(doorPaths, reportDoor);
    await page.reload();
    await button("우산함이 열리는 중입니다").waitFor();
    await page.clock.fastForward(31_000);
    await page.clock.fastForward(11_000);
    for (const returnButton of [page.locator(".standard-rental-return"),
      page.locator(".standard-slot").filter({ hasText: "우산 #01" }).locator("button.primary")]) {
      assert.equal(await returnButton.textContent(), "우산함이 열리는 중입니다");
      assert.ok(await returnButton.isDisabled());
    }
    assert.equal(await button("반납하기").count(), 0);
    await snapshot("mobile-student-opening");
    door = { opening: false, closing: true, closesAt: null };
    await page.clock.fastForward(2_001);
    await button("우산함이 닫히는 중입니다").waitFor();
    door = { opening: false, closing: false, closesAt: null };
    await page.clock.fastForward(2_001);
    await button("반납하기").waitFor();
    assert.ok(await button("반납하기").isEnabled());
    await page.unroute(doorPaths, reportDoor);
    const setSlotLock = locked => page.request.patch(origin + "/api/admin/lock/umbrella", { data: { deviceId: 1, locked } });
    const manage = action => page.request.patch(origin + "/api/admin/" + action, { data: { deviceId: 1 } });
    assert.ok((await manage("close")).ok());
    await page.clock.fastForward(11_000);
    await button("관리 중").waitFor();
    assert.ok(await button("관리 중").isDisabled());
    assert.ok(await button("우산 #01 반납하기").isDisabled());
    assert.equal((await page.request.post(origin + "/api/umbrella/return", { data: { deviceId: 1 } })).status(), 409);
    await snapshot("mobile-student-managed");
    assert.ok((await manage("release")).ok());
    await page.clock.fastForward(11_000);
    await button("반납하기").waitFor();
    assert.ok((await setSlotLock(true)).ok());
    await page.clock.fastForward(10_001);
    await button("관리자 잠금 중").waitFor();
    await page.reload();
    await button("관리자 잠금 중").waitFor();
    assert.ok(await button("관리자 잠금 중").isDisabled());
    assert.ok(await button("우산 #01 반납하기").isDisabled());
    await snapshot("mobile-student-locked");
    assert.equal((await page.request.post(origin + "/api/umbrella/return", { data: { deviceId: 1 } })).status(), 409);
    await link("마이페이지로 이동").click();
    await page.getByRole("heading", { name: "우산 #01 대여 중" }).waitFor();
    assert.ok(await button("관리자 잠금 중").isDisabled());
    assert.ok((await setSlotLock(false)).ok());
    await page.clock.fastForward(10_001);
    await button("반납하기").click();
    await button("반납하기", modal).click();
    await page.getByRole("heading", { name: "우산 대여가 가능해요!" }).waitFor();
    await link("관리자 페이지").click();
    await page.waitForURL("**/admin");
    await page.getByRole("heading", { name: "우산 대여 관리자 페이지" }).waitFor();
    await page.goto(origin + "/main");
    await link("관리자 페이지").waitFor();
    await link("관리자 페이지").click();
    await page.waitForURL("**/admin");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(origin + "/main/mole");
    await link("관리자 페이지").waitFor();
    await link("관리자 페이지").click();
    await page.waitForURL("**/admin");
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.evaluate(async () => {
      const login = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "s00000@gsm.hs.kr", password: "test123!" }) });
      if (!login.ok) throw new Error("Test login failed");
    });
    await page.goto(origin + "/mypage");
    await button("회원 탈퇴").click();
    await modal.getByLabel("비밀번호 확인").fill("test123!");
    await button("탈퇴하기", modal).click();
    await page.waitForURL("**/login");
    assert.deepEqual(errors, []);
    assert.equal(covered.has("PATCH /alarm/read"), true);
    assert.equal(covered.delete("GET /session"), true, "프론트 세션 확인 경로를 사용해야 합니다.");
    assert.equal(covered.delete("GET /push-config"), true, "웹 푸시 설정을 확인해야 합니다.");
    assert.deepEqual(covered, new Set(webRoutes.filter(route =>
      !route.endsWith("/alarm/push-tokens"))));
    console.log("UI requested " + covered.size + " web routes successfully.");

    await checkPushUI(browser, origin);
  } finally {
    await browser.close();
  }
}

async function checkPushUI(browser, origin) {
    const pushPage = await browser.newPage({ locale: "ko-KR" });
    const errors = [];
    pushPage.on("pageerror", error => errors.push(error.message));
    await pushPage.route("**/api/push-config", route => route.fulfill({ json: {
      configured: true, config: { apiKey: "test", projectId: "test", messagingSenderId: "123", appId: "test" },
      vapidKey: "test",
    } }));
    await pushPage.addInitScript(() => {
      Object.defineProperty(Notification, "permission", { configurable: true, value: "default" });
      Object.defineProperty(Notification, "requestPermission", { configurable: true, value: async () => {
        document.documentElement.dataset.permissionRequested = "yes";
        return "denied";
      } });
      window.addEventListener("rentrella-toast", event => {
        document.documentElement.dataset.lastPushToast = event.detail.text;
      });
    });
    await pushPage.goto(origin + "/login");
    await pushPage.getByLabel("이메일", { exact: true }).fill("s00000@gsm.hs.kr");
    await pushPage.getByLabel("비밀번호", { exact: true }).fill("test123!");
    await pushPage.getByRole("button", { name: "로그인 하기" }).click();
    const pushDialog = pushPage.getByRole("dialog", { name: "브라우저 알림 받기" });
    await pushDialog.waitFor();
    await pushDialog.getByRole("button", { name: "알림 허용" }).click();
    await pushPage.waitForFunction(() =>
      document.documentElement.dataset.lastPushToast === "브라우저 설정에서 알림 권한을 허용해 주세요.");
    await pushDialog.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    await pushPage.close();
    console.log("Browser push permission denial OK.");
}

// Every screen in Japanese: no Korean may remain except what people wrote themselves.
async function checkJapanese(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ja-JP" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (/hydrat/i.test(message.text())) errors.push(message.text()); });
  const button = (name, root = page) => root.getByRole("button", { name, exact: true }).first();
  const modal = page.getByRole("dialog");
  const written = ["한국어", "테스트", "우산함 점검 안내", "손잡이 교체 중", "우산 반납 시간이 지났습니다. 확인 후 반납해주세요.", "우산 반납 기한을 확인해 주세요."];

  async function check(name) {
    await page.evaluate(() => document.fonts.ready);
    for (const [size, width, height] of [["phone", 390, 844], ["desktop", 1440, 1000]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      await page.screenshot({ path: `.next/ui/ja-${name}-${size}.png`, animations: "disabled" });
      const korean = await page.evaluate(() => {
        const found = [];
        for (const element of document.body.querySelectorAll("*:not(script, style, textarea)")) {
          const own = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.data.trim());
          for (const text of [...own, ...["aria-label", "placeholder", "title"].map(key => element.getAttribute(key))]) {
            if (/[가-힣]/.test(text ?? "")) found.push(text);
          }
        }
        return found;
      });
      assert.deepEqual(korean.filter(text => !written.some(own => text.includes(own))), [], `${name}: 번역되지 않은 글`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} ${size} overflow`);
    }
    console.log("ja", name, "OK");
  }
  async function login(email) {
    await page.getByLabel("メールアドレス", { exact: true }).fill(email);
    await page.getByLabel("パスワード", { exact: true }).fill("test123!");
    await page.locator("form .auth-submit:visible").click();
  }

  await page.goto(origin + "/login");
  await button("日本語").click();
  await page.getByRole("heading", { name: "ログイン" }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "ja");
  await page.getByLabel("パスワード", { exact: true }).fill("invalid");
  await page.getByLabel("メールアドレス", { exact: true }).fill("s00000@gsm.hs.kr");
  await page.locator("form .auth-submit:visible").click();
  await page.getByText("メールアドレスまたはパスワードをご確認ください。").first().waitFor();
  await check("login");
  await page.goto(origin + "/signup");
  await page.getByRole("heading", { name: "新規登録" }).waitFor();
  await page.locator("form .auth-submit").click();
  await check("signup");
  await button("サービス利用規約に同意").click();
  await modal.waitFor();
  await check("policy");
  await page.goto(origin + "/reset-password");
  await page.getByRole("heading", { name: "パスワードをお忘れの方" }).waitFor();
  await check("reset");

  await page.goto(origin + "/login");
  await login("s00000@gsm.hs.kr");
  await page.waitForURL("**/main");
  await page.getByRole("heading", { name: "傘を借りられます！" }).waitFor();
  await check("home");
  await button("お問い合わせ").click();
  await modal.waitFor();
  await check("inquiry");
  await modal.locator("textarea").fill("テスト");
  await button("送信する", modal).click();
  await page.getByText("お問い合わせを受け付けました。回答はマイページで確認できます。").waitFor();
  await button("傘の一覧を見る").click();
  await page.waitForTimeout(1000);
  await check("list");
  await button("傘 #01を借りる").click();
  await modal.getByText("傘 #01を借りますか？").waitFor();
  await check("rent");
  await button("借りる", modal).click();
  await modal.waitFor({ state: "hidden" });
  await page.goto(origin + "/main");
  await page.getByRole("heading", { name: "傘 #01を利用中" }).waitFor();
  await check("renting");
  await button("紛失の報告").click();
  await modal.waitFor();
  await check("loss");
  await modal.getByText("鍵の紛失").click();
  await button("紛失を報告する", modal).click();
  await modal.waitFor({ state: "hidden" });

  await page.goto(origin + "/mypage");
  await page.getByRole("heading", { name: "認証済みのアカウント情報" }).waitFor();
  await check("account");
  await page.goto(origin + "/mypage?tab=alerts");
  await page.getByText("貸出完了 · 傘 #01").first().waitFor();
  await check("alerts");
  await page.goto(origin + "/mypage?tab=history");
  await page.getByText("鍵の紛失").first().waitFor();
  await check("history");
  await page.goto(origin + "/main/mole");
  await page.getByText("モグラ 02", { exact: true }).waitFor();
  await check("mole");
  await button("モグラ 01を返却する").click();
  await modal.getByRole("heading", { name: "モグラ 01の傘を返しますか？" }).waitFor();
  await check("mole-return");
  await button("返却する", modal).click();
  await modal.waitFor({ state: "hidden" });

  await context.request.post(origin + "/api/auth/login", { data: { email: "admin@gsm.hs.kr", password: "test123!" } });
  await page.goto(origin + "/admin");
  await page.getByRole("heading", { name: "傘の貸出 管理者ページ" }).waitFor();
  await page.getByText("延滞", { exact: false }).first().waitFor();
  await check("admin");
  const tabs = ["貸出中の生徒", "ロック操作", "ログの確認", "お問い合わせ管理", "紛失の報告"];
  for (const [index, name] of tabs.entries()) {
    await button(name, page.getByRole("navigation")).click();
    await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
    await page.waitForTimeout(300);
    await check("admin-" + (index + 1));
  }
  await button("ロック操作", page.getByRole("navigation")).click();
  for (const [index, name] of ["すべてロック", "ロック", "強制的に開ける", "強制的に閉める"].entries()) {
    await button(name, page.locator(".admin-page")).click();
    await modal.waitFor();
    await check("admin-dialog-" + (index + 1));
    await button("キャンセル", modal).click();
    await modal.waitFor({ state: "hidden" });
  }

  await page.goto(origin + "/mypage");
  await button("한국어").click();
  await page.getByRole("heading", { name: "인증된 계정 정보" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "인증된 계정 정보" }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "ko");
  assert.deepEqual(errors, []);
  await context.close();
  console.log("Japanese screens OK.");
}
