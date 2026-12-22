"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthPage, Field, schoolEmail } from "../auth/AuthShell";
import { api, errorMessage } from "../lib/api";
import { Notice } from "../ui";
import { notify } from "../Toast";
import { prepareHome } from "../student/student-data";

function prepareAdminPage() {
  void import("../admin/admin-data").then(({ prepareAdmin }) => prepareAdmin()).catch(() => {});
}

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [validate, setValidate] = useState(false);
  const [busy, setBusy] = useState(false);
  const prefetched = useRef(false);
  function warmHome() {
    if (prefetched.current) return;
    prefetched.current = true;
    router.prefetch("/main");
  }
  useEffect(() => {
    let active = true;
    void fetch("/api/session", { cache: "no-store" }).then(response => response.json())
      .then(async (session: { hasSession: boolean }) => {
        if (!active || !session.hasSession) return;
        const profile = await api<{ role: string }>("profile");
        if (active) {
          if (profile.role !== "ADMIN") prepareHome();
          else prepareAdminPage();
          router.replace(profile.role === "ADMIN" ? "/admin" : "/main");
        }
      }).catch(() => {});
    return () => { active = false; };
  }, [router]);

  const address = schoolEmail(email);
  const emailError = !address ? "이메일을 입력해 주세요." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? "이메일 주소를 확인해 주세요." : "";
  return (
    <AuthPage title="로그인" mobileDescription="학교 계정으로 우산을 빌리고 반납해요.">
      <form className="flex flex-1 flex-col gap-[22px] sm:gap-6" noValidate onSubmit={async event => {
        event.preventDefault();
        setValidate(true);
        if (busy || emailError || !password) return;
        warmHome();
        setBusy(true);
        setError("");
        try {
          const result = await api<{ role: string }>("auth/login", "POST", {
            email: address, password, remember,
          });
          if (result.role !== "ADMIN") prepareHome();
          else prepareAdminPage();
          notify("로그인했어요.");
          router.replace(result.role === "ADMIN" ? "/admin" : "/main");
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}>
        <Field type="email" label="이메일" placeholder="이메일을 입력해 주세요" autoComplete="username"
          value={email} onChange={v => { setEmail(v); setError(""); }} onFocus={warmHome}
          onBlur={() => { if (email && emailError) setError(emailError); }}
          error={validate || error === emailError ? emailError : ""} />
        <Field type="password" label="비밀번호" placeholder="비밀번호를 입력해 주세요" autoComplete="current-password"
          error={validate && !password ? "비밀번호를 입력해 주세요." : error.includes("비밀번호") ? error : ""} value={password} onChange={v => { setPassword(v); setError(""); }} onFocus={warmHome} />
        {error && error !== emailError && !error.includes("비밀번호") && <Notice error>{error}</Notice>}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2.5 text-[15px] font-medium">
            <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
            로그인 유지
          </label>
          <Link href="/reset-password" className="action-link max-sm:py-2">비밀번호를 잊었어요</Link>
        </div>
        <div className="auth-bottom">
          <button className="primary auth-submit hidden sm:inline-flex" disabled={busy || !!(validate && (emailError || !password))}>
            {busy ? "로그인 확인 중…" : "로그인 하기"}
          </button>
          <button className="primary auth-submit sm:hidden" disabled={busy || !!emailError || !password}>
            {busy ? "로그인 확인 중…" : "로그인"}
          </button>
          <p className="auth-footer">계정이 없나요? <Link className="action-link" href="/signup">회원가입</Link></p>
        </div>
      </form>
    </AuthPage>
  );
}
