"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Dialog, Notice } from "../ui";
import { AuthPage, Field } from "./AuthShell";
import { notify } from "../Toast";

export default function PasswordForm({ signup = false }: { signup?: boolean }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState<"send" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const normalized = email.trim().toLowerCase();
  const sent = !!sentTo && sentTo === normalized;
  const validEmail = signup ? /^s\d+@gsm\.hs\.kr$/.test(normalized) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  const score = [password.length >= 6 && password.length <= 20, /[a-z]/i.test(password),
    /\d/.test(password), /[^a-z0-9]/i.test(password)].filter(Boolean).length;
  const strength = score === 4 ? 3 : score === 3 ? 2 : 1;
  const canSubmit = sent && code.length === 6 && strength === 3 && password === confirmation && (!signup || agreed);
  const title = signup ? "회원가입" : "비밀번호 변경";

  async function sendCode() {
    if (!validEmail || busy) return;
    setBusy("send");
    setError("");
    try {
      await api(signup ? "auth/email/signup-code" : "auth/email/password-reset-code", "POST", { email: normalized });
      setCode("");
      setSentTo(normalized);
      notify("인증코드를 이메일로 보냈어요. 받은 편지함을 확인해 주세요.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (complete) {
    return <AuthPage title={title + " 완료"} description="이메일과 비밀번호로 로그인해 주세요.">
      <Link href="/login" className="primary w-full">로그인 하기</Link>
    </AuthPage>;
  }

  return (
    <AuthPage title={title} description={signup ? undefined : "이메일 인증 후 비밀번호를 변경할 수 있어요."}>
      <form className="space-y-6" onSubmit={async event => {
        event.preventDefault();
        if (busy || !canSubmit) return;
        setError("");
        setBusy("submit");
        try {
          await api(signup ? "auth/signup" : "auth/password/reset", "POST", {
            email: normalized, verificationCode: code, ...(signup ? { password } : { newPassword: password }),
          });
          setComplete(true);
          notify(signup ? "회원가입이 완료됐어요." : "비밀번호가 변경됐어요.");
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(null);
        }
      }}>
        <div className="space-y-3">
          <div className="flex items-end gap-2 sm:gap-3">
            <Field label="이메일" value={email} onChange={value => {
              setEmail(value); setCode(""); setSentTo(""); setError("");
            }} type="email" autoComplete="email" disabled={!!busy} placeholder="이메일을 입력해 주세요." />
            <button type="button" className="secondary min-h-14 shrink-0 px-2 text-xs sm:px-4 sm:text-sm"
              disabled={!validEmail || !!busy} onClick={sendCode}>
              {busy === "send" ? "발송 중…" : sent ? "재발송" : "인증코드 발송"}
            </button>
          </div>
          {signup && !sent && <p className="caption">학교 이메일을 입력해 주세요. 예) s25013@gsm.hs.kr</p>}
          {(sent || !signup) && <Field label="인증코드" placeholder="인증번호 6자리를 입력해 주세요."
            autoComplete="one-time-code" value={code} onChange={setCode} disabled={!sent || !!busy} />}
          {sent && <p role="status" className="text-sm text-[#1675bc]">가장 최근에 받은 6자리 코드를 입력해 주세요. {title} 시 확인합니다.</p>}
          <Field type="password" label="비밀번호" value={password} onChange={setPassword}
            autoComplete="new-password" placeholder="비밀번호를 입력해 주세요." />
        </div>
        <div className="rounded-lg border border-[#d9e1ec] px-4 py-3 shadow-sm">
          <div className="flex justify-between text-sm font-bold">
            비밀번호 안전도
            <span className={["", "text-red-600", "text-amber-600", "text-green-600"][strength]}>
              {["", "약함", "보통", "안전"][strength]}
            </span>
          </div>
          <div className="my-2 flex gap-1">{[1, 2, 3].map(i => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i > strength ? "bg-[#d9e1ec]" :
              ["", "bg-red-600", "bg-amber-400", "bg-green-500"][strength]}`} />
          ))}</div>
          <p className="text-xs text-[#526178]">6~20자, 영문+숫자+특수문자 포함</p>
        </div>
        <Field type="password" label="비밀번호 확인" value={confirmation} onChange={setConfirmation}
          autoComplete="new-password" placeholder="비밀번호를 다시 입력해 주세요." />
        {confirmation && confirmation !== password && <p className="text-sm text-red-600">비밀번호가 일치하지 않습니다.</p>}
        {signup && <div className="flex items-center gap-3 text-sm font-medium">
          <input aria-label="개인정보 수집 및 이용에 동의" type="checkbox" checked={agreed}
            onChange={() => agreed ? setAgreed(false) : setPrivacy(true)} />
          <button type="button" className="hover:underline" onClick={() => setPrivacy(true)}>개인정보 수집 및 이용에 동의</button>
        </div>}
        <Notice error>{error}</Notice>
        <button className="primary w-full" disabled={!canSubmit || !!busy}>
          {busy === "submit" ? "처리 중…" : signup ? "회원가입 하기" : "비밀번호 변경하기"}
        </button>
      </form>
      <p className="mt-8 flex flex-wrap justify-center gap-x-5 text-sm text-[#71849f]">
        {signup ? "이미 계정이 있나요?" : "비밀번호가 기억나셨나요?"}
        <Link href="/login" className="action-link">{signup ? "로그인" : "로그인으로 돌아가기"}</Link>
      </p>
      {privacy && <Privacy onClose={() => setPrivacy(false)} onAgree={() => { setAgreed(true); setPrivacy(false); }} />}
    </AuthPage>
  );
}

function Privacy({ onClose, onAgree }: { onClose: () => void; onAgree: () => void }) {
  const [read, setRead] = useState(false);
  return <Dialog wide title="개인정보 수집 및 이용 동의" onClose={onClose}>
    <div className="max-h-[45dvh] overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600"
      tabIndex={0} ref={element => {
        if (element && element.clientHeight >= element.scrollHeight) setRead(true);
      }} onScroll={event => {
        const element = event.currentTarget;
        if (element.scrollTop + element.clientHeight >= element.scrollHeight - 8) setRead(true);
      }}>
      <p className="font-black text-[#111728]">1. 수집하는 개인정보 항목</p>
      <p className="mt-2">
        Rentrella는 회원가입 및 우산 대여 서비스 제공을 위해 학교 이메일,
        비밀번호, 서비스 이용 기록, 우산 대여 및 반납 기록을 수집합니다.
      </p>

      <p className="mt-6 font-black text-[#111728]">2. 개인정보 수집 목적</p>
      <p className="mt-2">
        수집된 정보는 회원 식별, 학교 구성원 확인, 우산 대여 가능 여부 확인,
        반납 관리, 연체 상태 안내, 문의 응대 목적으로만 사용됩니다.
      </p>

      <p className="mt-6 font-black text-[#111728]">3. 보관 및 이용 기간</p>
      <p className="mt-2">
        회원 정보는 서비스 이용 기간 동안 보관되며, 회원 탈퇴 또는 서비스
        이용 종료 요청 시 지체 없이 삭제됩니다. 단, 대여 및 반납 기록은
        분쟁 방지와 운영 기록 확인을 위해 필요한 기간 동안 보관될 수 있습니다.
      </p>

      <p className="mt-6 font-black text-[#111728]">4. 동의 거부 권리</p>
      <p className="mt-2">
        사용자는 개인정보 수집 및 이용에 동의하지 않을 수 있습니다. 다만,
        필수 정보 수집에 동의하지 않을 경우 Rentrella 회원가입 및 우산 대여
        서비스를 이용할 수 없습니다.
      </p>

      <p className="mt-6 font-black text-[#111728]">5. 개인정보 보호</p>
      <p className="mt-2">
        Rentrella는 수집된 개인정보가 외부에 임의로 공개되지 않도록 관리하며,
        서비스 운영 목적 외의 용도로 사용하지 않습니다. 개인정보 접근은 서비스
        운영에 필요한 범위로 제한됩니다.
      </p>

      <p className="mt-6 font-black text-[#111728]">6. 문의</p>
      <p className="mt-2">
        개인정보 처리와 관련된 문의는 서비스 내 문의하기 기능을 통해 접수할 수
        있습니다. 접수된 문의는 확인 후 필요한 안내를 제공합니다.
      </p>
    </div>
    <button className="primary mt-4 w-full" disabled={!read} onClick={onAgree}>확인했습니다</button>
  </Dialog>;
}
