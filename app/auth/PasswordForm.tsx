"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Dialog, Notice } from "../ui";
import { AuthPage, Field, schoolEmail } from "./AuthShell";
import { notify } from "../Toast";
import { useResource } from "../lib/use-resource";
import { loadProfile, studentAge } from "../student/student-data";

const codeMinutes = Number(process.env.NEXT_PUBLIC_EMAIL_CODE_VALIDITY_MINUTES) || 3;

function Countdown({ sentAt }: { sentAt: number }) {
  const [left, setLeft] = useState(codeMinutes * 60);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((sentAt + codeMinutes * 60000 - Date.now()) / 1000));
      setLeft(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sentAt]);
  return <span className="text-[13px] font-semibold text-[#dc2626] tabular-nums" role="timer">
    {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
  </span>;
}

export default function PasswordForm({ signup = false, fromSettings = false }: { signup?: boolean; fromSettings?: boolean }) {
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
  const [sentAt, setSentAt] = useState(0);
  const [emailBlurred, setEmailBlurred] = useState(false);
  const [passwordBlurred, setPasswordBlurred] = useState(false);
  const [signupPasswordError, setSignupPasswordError] = useState("");
  const [signupConfirmationError, setSignupConfirmationError] = useState("");
  const profile = useResource(loadProfile, studentAge, fromSettings, studentAge);
  const displayedEmail = fromSettings ? profile.data?.email ?? "" : email;
  const normalized = schoolEmail(displayedEmail);
  const sent = !!sentTo && sentTo === normalized;
  const validEmail = signup ? /^s\d+@gsm\.hs\.kr$/.test(normalized) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  const signupStrength = [/[A-Za-z\p{Script=Hangul}]/u, /\d/, /[\p{P}\p{S}]/u]
    .filter(pattern => pattern.test(password)).length;
  const validLength = password.length >= 6 && password.length <= 20;
  const validResetPassword = !signup && validLength && /[a-z]/i.test(password) &&
    /\d/.test(password) && /[^a-z0-9]/i.test(password);
  const strength = signup ? signupStrength : validResetPassword ? (password.length >= 8 ? 3 : 2) : 1;
  const descriptions = ["", "영문, 숫자, 특수문자를 모두 넣어 주세요.", "조금 더 길게 만들면 안전해져요.", "좋아요! 안전한 비밀번호예요."];
  const colors = ["", "#dc2626", "#c2410c", "#169452"];
  const canReset = sent && code.length === 6 && validResetPassword && password === confirmation;
  const title = signup ? "회원가입" : fromSettings ? "비밀번호 변경" : "비밀번호 찾기";
  const invalidCode = error.includes("인증코드");
  const emailMessage = emailBlurred && email && !validEmail
    ? signup ? '이메일은 "sXXXXX@gsm.hs.kr" 형식을 따라야 합니다.' : "이메일 주소를 확인해 주세요."
    : error.includes("이메일") ? error : "";

  const passwordError = signup ? signupPasswordError : password && passwordBlurred && !validResetPassword
    ? "비밀번호는 6~20자, 영문·숫자·특수문자를 포함해 주세요." : "";
  const confirmationError = signup ? signupConfirmationError : confirmation && password !== confirmation
    ? "비밀번호가 일치하지 않습니다." : "";

  async function sendCode() {
    if (!validEmail || busy) return;
    setBusy("send");
    setError("");
    try {
      await api(signup ? "auth/email/signup-code" : "auth/email/password-reset-code", "POST", { email: normalized });
      setCode("");
      setSentTo(normalized);
      setSentAt(Date.now());
      notify("인증코드를 이메일로 보냈어요. 받은 편지함을 확인해 주세요.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (complete) {
    return <AuthPage title={title + " 완료"} description={signup ? "이메일과 비밀번호로 로그인해 주세요." : "새 비밀번호로 다시 로그인해 주세요."}>
      <Link href="/login" className="primary mb-6 w-full sm:mb-0">로그인 하기</Link>
    </AuthPage>;
  }

  return (
    <AuthPage title={title} backHref={fromSettings ? "/mypage" : undefined} description={signup ? undefined : "학교 이메일로 인증하고 새 비밀번호를 설정해요."}
      mobileDescription={signup ? "학교 이메일로 1분이면 가입할 수 있어요." : undefined}>
      <form noValidate className="flex flex-1 flex-col gap-[22px] sm:gap-6" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setError("");
        if (signup) {
          const passwordMessage = !validLength ? "비밀번호를 6~20자로 입력해 주세요."
            : signupStrength !== 3 ? "영문 또는 한글, 숫자, 특수문자를 모두 포함해 주세요." : "";
          const confirmationMessage = !confirmation ? "비밀번호 확인을 입력해 주세요."
            : password !== confirmation ? "비밀번호가 일치하지 않습니다." : "";
          setSignupPasswordError(passwordMessage);
          setSignupConfirmationError(confirmationMessage);
          if (passwordMessage || confirmationMessage) return;
          if (!validEmail || !sent || code.length !== 6 || !agreed) {
            setError(!validEmail ? "학교 이메일을 확인해 주세요."
              : !sent ? "이메일 인증번호를 받아 주세요."
              : code.length !== 6 ? "인증코드 6자리를 입력해 주세요." : "개인정보 수집 및 이용에 동의해 주세요.");
            return;
          }
        } else if (!canReset) return;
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
        {fromSettings && profile.error && <Notice error>{profile.error}</Notice>}
        <Field label="이메일" value={displayedEmail} readOnly={fromSettings} onChange={value => {
          setEmail(value); setCode(""); setSentTo(""); setError(""); setEmailBlurred(false);
        }} type="email" autoComplete="email" disabled={!!busy || (fromSettings && !profile.data)}
          placeholder={fromSettings ? profile.error ? "계정 이메일을 불러오지 못했어요" : "계정 이메일 확인 중…" : "이메일을 입력해 주세요"} autoFocus={!fromSettings}
          onBlur={() => setEmailBlurred(true)} error={emailMessage}
          hint={sent && <span className="text-[#16a34a]" role="status">✓ 인증번호를 보냈어요. 메일을 확인해 주세요.</span>} />
        {fromSettings && <Notice error>{profile.error}</Notice>}
        <Field label="인증번호" placeholder="인증번호 6자리를 입력해 주세요" autoComplete="one-time-code"
          value={code} onChange={v => { setCode(v); setError(""); }} disabled={!sent || !!busy}
          suffix={sent && <Countdown key={sentAt} sentAt={sentAt} />}
          error={invalidCode ? error : ""} hint={sent && code.length !== 6 ? "메일이 안 왔다면 스팸함을 확인해 주세요." : undefined}
          action={<button type="button" className="secondary h-[52px] shrink-0 px-3 text-sm enabled:text-[#1e88e5] shadow-none sm:px-4 sm:text-[15px]"
            disabled={!validEmail || !!busy} onClick={sendCode}>
            {busy === "send" ? "발송 중…" : sent ? "재발송" : "인증번호 받기"}
          </button>} />
        <div>
          <Field type="password" label="비밀번호" value={password} onChange={v => {
            setPassword(v);
            setPasswordBlurred(false);
            setSignupPasswordError("");
            setSignupConfirmationError("");
          }} onBlur={signup ? undefined : () => setPasswordBlurred(true)} error={passwordError}
            autoComplete="new-password" placeholder="비밀번호를 입력해 주세요" />
          <div className="mt-5 grid grid-cols-3 gap-1" role="meter" aria-label="비밀번호 강도"
            aria-valuemin={0} aria-valuemax={3} aria-valuenow={strength}>
            {[1, 2, 3].map(i => <span key={i} className="h-1 rounded-full bg-[#e5ebf2]"
              style={{ backgroundColor: i <= strength ? colors[strength] : undefined }} />)}
          </div>
          <p className="mt-1.5 text-[13px] text-[#6b7280]">
            <strong className="mr-2" style={{ color: colors[strength] }}>
              {(signup ? ["", "1단계", "2단계", "3단계"] : ["", "약해요", "보통이에요", "안전해요"])[strength]}
            </strong>
            {signup ? "영문 또는 한글 · 숫자 · 특수문자" : password ? descriptions[strength] : "특수문자를 넣으면 더 안전해져요."}
          </p>
        </div>
        <Field type="password" label="비밀번호 확인" value={confirmation} onChange={v => {
          setConfirmation(v);
          setSignupConfirmationError("");
        }} error={confirmationError}
          autoComplete="new-password" placeholder="비밀번호를 다시 입력해 주세요" />
        {signup && <div className="flex items-center gap-2.5 text-[15px] leading-[21px] font-medium max-sm:rounded-xl max-sm:border max-sm:border-gray-200 max-sm:p-4">
          <input aria-label="개인정보 수집 및 이용에 동의" type="checkbox" checked={agreed}
            onChange={() => agreed ? setAgreed(false) : setPrivacy(true)} />
          <button type="button" className="text-left hover:underline" onClick={() => setPrivacy(true)}>개인정보 수집 및 이용에 동의</button>
        </div>}
        {!invalidCode && !emailMessage && <Notice error>{error}</Notice>}
        <div className="auth-bottom">
          <button className="primary auth-submit" disabled={!!busy || (!signup && !canReset)}>
            {busy === "submit" ? "처리 중…" : signup ? "회원가입 하기" : "비밀번호 바꾸기"}
          </button>
          <p className="auth-footer">
            {!fromSettings && (signup ? "이미 계정이 있나요?" : "비밀번호가 기억나셨나요?")}
            <Link href={fromSettings ? "/mypage" : "/login"} className="action-link">{fromSettings ? "설정으로 돌아가기" : signup ? "로그인" : "로그인으로 돌아가기"}</Link>
          </p>
        </div>
      </form>
      {privacy && <Privacy onClose={() => setPrivacy(false)} onAgree={() => { setAgreed(true); setPrivacy(false); }} />}
    </AuthPage>
  );
}

function Privacy({ onClose, onAgree }: { onClose: () => void; onAgree: () => void }) {
  const [read, setRead] = useState(false);
  const terms = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = terms.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (element.clientHeight > 0 && element.clientHeight >= element.scrollHeight) setRead(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <Dialog wide title="개인정보 수집 및 이용 동의" onClose={onClose}>
    <p className="mb-5 text-sm text-[#9aa8bc]">내용을 끝까지 확인해야 동의 버튼을 누를 수 있습니다.</p>
    <div className="h-[309px] max-h-[45dvh] overflow-y-auto border-t border-[#eef3f9] px-3 py-3.5 text-sm leading-[1.6] text-gray-700"
      tabIndex={0} ref={terms} onScroll={event => {
        const element = event.currentTarget;
        if (element.scrollTop + element.clientHeight >= element.scrollHeight - 8) setRead(true);
      }}>
      <p className="text-[15px] leading-[21px] font-bold text-[#111827]">1. 수집하는 개인정보 항목</p>
      <p className="mt-2">
        Rentrella는 회원가입 및 우산 대여 서비스 제공을 위해 학교 이메일,
        비밀번호, 서비스 이용 기록, 우산 대여 및 반납 기록을 수집합니다.
      </p>

      <p className="mt-3.5 text-[15px] leading-[21px] font-bold text-[#111827]">2. 개인정보 수집 목적</p>
      <p className="mt-2">
        수집된 정보는 회원 식별, 학교 구성원 확인, 우산 대여 가능 여부 확인,
        반납 관리, 연체 상태 안내, 문의 응대 목적으로만 사용됩니다.
      </p>

      <p className="mt-3.5 text-[15px] leading-[21px] font-bold text-[#111827]">3. 보관 및 이용 기간</p>
      <p className="mt-2">
        회원 정보는 서비스 이용 기간 동안 보관되며, 회원 탈퇴 또는 서비스
        이용 종료 요청 시 지체 없이 삭제됩니다. 단, 대여 및 반납 기록은
        분쟁 방지와 운영 기록 확인을 위해 필요한 기간 동안 보관될 수 있습니다.
      </p>

      <p className="mt-6 text-[15px] leading-[21px] font-bold text-[#111827]">4. 동의 거부 권리</p>
      <p className="mt-2">
        사용자는 개인정보 수집 및 이용에 동의하지 않을 수 있습니다. 다만,
        필수 정보 수집에 동의하지 않을 경우 Rentrella 회원가입 및 우산 대여
        서비스를 이용할 수 없습니다.
      </p>

      <p className="mt-3.5 text-[15px] leading-[21px] font-bold text-[#111827]">5. 개인정보 보호</p>
      <p className="mt-2">
        Rentrella는 수집된 개인정보가 외부에 임의로 공개되지 않도록 관리하며,
        서비스 운영 목적 외의 용도로 사용하지 않습니다. 개인정보 접근은 서비스
        운영에 필요한 범위로 제한됩니다.
      </p>

      <p className="mt-3.5 text-[15px] leading-[21px] font-bold text-[#111827]">6. 문의</p>
      <p className="mt-2">
        개인정보 처리와 관련된 문의는 서비스 내 문의하기 기능을 통해 접수할 수
        있습니다. 접수된 문의는 확인 후 필요한 안내를 제공합니다.
      </p>
    </div>
    <button className="primary mt-5 min-h-[54px] w-full text-[17px]" disabled={!read} onClick={onAgree}>확인했습니다</button>
  </Dialog>;
}
