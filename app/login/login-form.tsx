"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthPage, Field } from "../auth/AuthShell";
import { api, errorMessage } from "../lib/api";
import { Notice } from "../ui";
import { notifyNextPage } from "../Toast";

export default function LoginForm({ hasSession }: { hasSession: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(hasSession);
  useEffect(() => {
    if (hasSession) {
      let active = true;
      api<{ role: string }>("profile").then(profile => {
        if (active) window.location.replace(profile.role === "ADMIN" ? "/admin" : "/main");
      }).catch(() => { if (active) setBusy(false); });
      return () => { active = false; };
    }
  }, [hasSession]);

  return (
    <AuthPage title="로그인">
      <form className="space-y-8" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          const result = await api<{ role: string }>("auth/login", "POST", {
            email: email.trim().toLowerCase(), password, remember,
          });
          notifyNextPage("로그인했어요.");
          window.location.replace(result.role === "ADMIN" ? "/admin" : "/main");
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}>
        <div className="space-y-3 py-2">
          <Field type="email" label="이메일" placeholder="이메일을 입력해 주세요." autoComplete="username"
            value={email} onChange={setEmail} />
          <Field type="password" label="비밀번호" placeholder="비밀번호를 입력해 주세요." autoComplete="current-password"
            value={password} onChange={setPassword} />
          <Notice error>{error}</Notice>
        </div>
        <div className="flex items-center justify-between gap-2 px-1 py-1 text-sm">
          <label className="flex cursor-pointer items-center gap-3 font-medium text-[#374151]">
            <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
            로그인 유지
          </label>
          <Link href="/reset-password" className="action-link">비밀번호 찾기</Link>
        </div>
        <button className="primary w-full" disabled={busy}>{busy ? "로그인 확인 중…" : "로그인 하기"}</button>
      </form>
      <p className="mt-8 flex justify-center gap-5 py-1 text-sm text-[#71849f]">
        계정이 없나요? <Link className="action-link" href="/signup">회원가입</Link>
      </p>
    </AuthPage>
  );
}
