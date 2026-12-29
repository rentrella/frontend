"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { Dialog, Notice } from "../ui";
import { AuthPage, Field, schoolEmail } from "./AuthShell";
import { signupPolicies, type SignupPolicy } from "./signup-policies";
import { notify } from "../Toast";
import { useResource } from "../lib/use-resource";
import { loadProfile, studentAge } from "../student/student-data";
import { useLocale, useT } from "../Locale";

const requiredPolicies = ["terms", "privacy", "damage"] as const;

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
  const t = useT();
  const { locale } = useLocale();
  const policies = signupPolicies[locale];
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [openPolicy, setOpenPolicy] = useState<SignupPolicy | null>(null);
  const [agreements, setAgreements] = useState<Record<SignupPolicy, boolean>>({ terms: false, privacy: false, damage: false });
  const agreed = requiredPolicies.every(policy => agreements[policy]);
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
    return <AuthPage title={signup ? "회원가입 완료" : fromSettings ? "비밀번호 변경 완료" : "비밀번호 찾기 완료"} description={signup ? "이메일과 비밀번호로 로그인해 주세요." : "새 비밀번호로 다시 로그인해 주세요."}>
      <Link href="/login" className="primary mb-6 w-full sm:mb-0">{t("로그인 하기")}</Link>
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
              : code.length !== 6 ? "인증코드 6자리를 입력해 주세요." : "가입 필수 동의 항목 세 가지에 모두 동의해 주세요.");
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
          hint={sent && <span className="text-[#16a34a]" role="status">{t("✓ 인증번호를 보냈어요. 메일을 확인해 주세요.")}</span>} />
        {fromSettings && <Notice error>{profile.error}</Notice>}
        <Field label="인증번호" placeholder="인증번호 6자리를 입력해 주세요" autoComplete="one-time-code"
          value={code} onChange={v => { setCode(v); setError(""); }} disabled={!sent || !!busy}
          suffix={sent && <Countdown key={sentAt} sentAt={sentAt} />}
          error={invalidCode ? error : ""} hint={sent && code.length !== 6 ? t("메일이 안 왔다면 스팸함을 확인해 주세요.") : undefined}
          action={<button type="button" className="secondary h-[52px] shrink-0 px-3 text-sm enabled:text-[#1e88e5] shadow-none sm:px-4 sm:text-[15px]"
            disabled={!validEmail || !!busy} onClick={sendCode}>
            {busy === "send" ? t("발송 중…") : sent ? t("재발송") : t("인증번호 받기")}
          </button>} />
        <div>
          <Field type="password" label="비밀번호" value={password} onChange={v => {
            setPassword(v);
            setPasswordBlurred(false);
            setSignupPasswordError("");
            setSignupConfirmationError("");
          }} onBlur={signup ? undefined : () => setPasswordBlurred(true)} error={passwordError}
            autoComplete="new-password" placeholder="비밀번호를 입력해 주세요" />
          <div className="mt-5 grid grid-cols-3 gap-1" role="meter" aria-label={t("비밀번호 강도")}
            aria-valuemin={0} aria-valuemax={3} aria-valuenow={strength}>
            {[1, 2, 3].map(i => <span key={i} className="h-1 rounded-full bg-[#e5ebf2]"
              style={{ backgroundColor: i <= strength ? colors[strength] : undefined }} />)}
          </div>
          <p className="mt-1.5 text-[13px] text-[#6b7280]">
            <strong className="mr-2" style={{ color: colors[strength] }}>
              {(signup ? ["", "1단계", "2단계", "3단계"] : ["", "약해요", "보통이에요", "안전해요"]).map(label => t(label))[strength]}
            </strong>
            {signup ? t("영문 또는 한글 · 숫자 · 특수문자") : password ? descriptions[strength] : t("특수문자를 넣으면 더 안전해져요.")}
          </p>
        </div>
        <Field type="password" label="비밀번호 확인" value={confirmation} onChange={v => {
          setConfirmation(v);
          setSignupConfirmationError("");
        }} error={confirmationError}
          autoComplete="new-password" placeholder="비밀번호를 다시 입력해 주세요" />
        {signup && <fieldset className="space-y-3 rounded-xl border border-gray-200 p-4 text-sm">
          <legend className="px-1 font-semibold">{t("가입 필수 동의")}</legend>
          {requiredPolicies.map(policy => <div key={policy} className="flex items-start gap-2.5">
            <input aria-label={policies[policy].label} type="checkbox" checked={agreements[policy]}
              onChange={() => {
                if (agreements[policy]) setAgreements(previous => ({ ...previous, [policy]: false }));
                else setOpenPolicy(policy);
              }} />
            <button type="button" className="text-left font-medium underline-offset-4 hover:underline"
              onClick={() => setOpenPolicy(policy)}>{policies[policy].label}</button>
          </div>)}
        </fieldset>}
        {!invalidCode && !emailMessage && <Notice error>{error}</Notice>}
        <div className="auth-bottom">
          <button className="primary auth-submit" disabled={!!busy || (!signup && !canReset)}>
            {busy === "submit" ? t("처리 중…") : signup ? t("회원가입 하기") : t("비밀번호 바꾸기")}
          </button>
          <p className="auth-footer">
            {!fromSettings && (signup ? t("이미 계정이 있나요?") : t("비밀번호가 기억나셨나요?"))}
            <Link href={fromSettings ? "/mypage" : "/login"} className="action-link">{fromSettings ? t("설정으로 돌아가기") : signup ? t("로그인") : t("로그인으로 돌아가기")}</Link>
          </p>
        </div>
      </form>
      {openPolicy && <PolicyDialog key={openPolicy} policy={openPolicy} onClose={() => setOpenPolicy(null)}
        onAgree={() => {
          setAgreements(previous => ({ ...previous, [openPolicy]: true }));
          setOpenPolicy(null);
          setError("");
        }} />}
    </AuthPage>
  );
}

function PolicyDialog({ policy, onClose, onAgree }: {
  policy: SignupPolicy; onClose: () => void; onAgree: () => void;
}) {
  const t = useT();
  const { locale } = useLocale();
  const document = signupPolicies[locale][policy];
  return <Dialog wide title={document.title} onClose={onClose}>
    <div className="max-h-[45dvh] space-y-4 overflow-y-auto border-t border-[#eef3f9] px-2 py-4 text-sm leading-relaxed text-slate-700"
      tabIndex={0} role="region" aria-label={t("{title} 본문", { title: document.title })}>
      {document.sections.map(([title, body]) => <section key={title}>
        <h3 className="font-bold text-slate-900">{title}</h3>
        <p className="mt-1.5">{body}</p>
      </section>)}
    </div>
    <button type="button" className="primary mt-4 w-full" onClick={onAgree}>{t("동의합니다")}</button>
  </Dialog>;
}
