import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { device, lockReasons, lossCategories, type LossCategory, type Profile, type Slot } from "../lib/models";
import { Dialog, Notice } from "../ui";

export type Action =
  | { type: "inquiry" | "notifications" | "logout" }
  | { type: "rent" | "return" | "loss"; id: number }
  | { type: "issue"; slots: Slot[] };

const titles = {
  inquiry: "문의하기", notifications: "알림 설정", logout: "로그아웃 하기",
  rent: "우산 대여", return: "우산 반납", loss: "분실 신고", issue: "고장·빈 칸 신고",
};

export function LogoutDialog({ close }: { close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <Dialog title={titles.logout} onClose={close} busy={busy}>
    <p className="caption mb-4">Rentrella 계정을 로그아웃 하시겠어요?</p>
    <Notice error>{error}</Notice>
    <div className="grid grid-cols-2 gap-2">
      <button className="secondary" disabled={busy} onClick={close}>돌아가기</button>
      <button className="primary" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          await api("auth/logout", "POST");
          window.location.replace("/login");
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}>로그아웃</button>
    </div>
  </Dialog>;
}

export default function Actions({ action, profile, close, submit, busy, failure }: {
  action: Action; profile: Profile; close: () => void;
  submit: (path: string, method: "POST" | "PATCH", body: unknown, success: string) => Promise<void>;
  busy: boolean; failure: string;
}) {
  const [content, setContent] = useState("");
  const [slot, setSlot] = useState(() => action.type === "issue" ? action.slots[0].deviceId : 0);
  const [reason, setReason] = useState<keyof typeof lockReasons>("BROKEN");
  const [category, setCategory] = useState<LossCategory>("UMBRELLA");
  const { type } = action;
  if (type === "logout") return <LogoutDialog close={close} />;
  return <Dialog wide={type === "inquiry" || type === "issue"} title={titles[type]} onClose={close} busy={busy}>
    {type === "notifications" && <>
      <p className="caption mb-4">Rentrella 사이트를 이용하면서<br />서비스 소식과 우산 대여 및 반납 관련 알림을 받습니다.</p>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map(enabled => (
          <button key={String(enabled)} className="secondary" disabled={busy} aria-pressed={profile.notificationsEnabled === enabled}
            onClick={() => submit("profile/notifications", "PATCH", { enabled }, "알림 설정을 저장했습니다.")}>
            알림 {enabled ? "허용" : "거부"}
            <span className={`size-5 rounded-full border-2 p-[3px] bg-clip-content ${profile.notificationsEnabled === enabled ?
              "border-[#5daeea] bg-[#5daeea]" : "border-[#9aa8bc]"}`} />
          </button>
        ))}
      </div>
    </>}
    {(type === "rent" || type === "return") && <>
      <p className="mb-5">{device(action.id)}을 {type === "rent" ? "대여" : "반납"}하시겠어요?</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="secondary" disabled={busy} onClick={close}>취소</button>
        <button className="primary" disabled={busy} onClick={() =>
          submit(type === "rent" ? "umbrella/rental" : "umbrella/return", "POST",
            { deviceId: action.id }, titles[type] + " 요청을 접수했습니다. 우산 칸을 확인해 주세요.")}>
          {busy ? "처리 중…" : type === "rent" ? "대여하기" : "반납하기"}
        </button>
      </div>
    </>}
    {(type === "inquiry" || type === "loss" || type === "issue") && (
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (type === "inquiry") void submit("inquiry", "POST", { content: content.trim() }, "문의를 접수했습니다. 마이페이지에서 답변을 확인할 수 있어요.");
        if (type === "loss") void submit("umbrella/loss-reports", "POST",
          { rentalId: action.id, category, description: content.trim() }, "분실 신고를 접수했습니다.");
        if (type === "issue") void submit("inquiry", "POST",
          { content: `[고장·빈 칸 신고] ${device(slot)} · ${lockReasons[reason]}\n${content.trim()}`.trim() },
          "관리자에게 신고했습니다. 마이페이지의 문의 내역에서 답변을 확인할 수 있어요.");
      }}>
        {type === "inquiry" && <p className="caption">우산 대여, 반납, 서비스 이용 중 궁금한 내용을 남겨주세요.</p>}
        {type === "loss" && <label className="block text-sm font-medium">분실 유형
          <select className="control mt-2" value={category} onChange={e => setCategory(e.target.value as LossCategory)}>
            {Object.entries(lossCategories).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>}
        {type === "issue" && <>
          <p className="caption">관리자가 문의를 확인한 뒤 필요한 경우 해당 칸을 잠급니다. 칸 번호를 확인해 주세요.</p>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="우산 칸" className="control" value={slot} onChange={e => setSlot(Number(e.target.value))}>
              {action.slots.map(s => <option key={s.deviceId} value={s.deviceId}>{device(s.deviceId)}</option>)}
            </select>
            <select aria-label="신고 사유" className="control" value={reason} onChange={e => setReason(e.target.value as keyof typeof lockReasons)}>
              {Object.entries(lockReasons).filter(([key]) => key !== "ALL_LOCKED").map(([key, value]) =>
                <option key={key} value={key}>{value}</option>)}
            </select>
          </div>
        </>}
        <label className="block text-sm font-medium">
          {type === "inquiry" ? "문의 내용" : type === "issue" ? "추가 설명 (선택)" : "분실 경위"}
          <textarea className="control mt-2 block min-h-32 shadow-[0_3px_4px_#d9e1ec]"
            required={type !== "issue"} value={content} onChange={e => setContent(e.target.value)}
            maxLength={type === "issue" ? 255 : type === "loss" ? 1000 : 2000}
            placeholder={type === "inquiry" ? "문의할 내용을 입력해 주세요." : "상황을 설명해 주세요."} />
        </label>
        <button className="primary w-full" disabled={busy || (type !== "issue" && !content.trim())}>
          {busy ? "처리 중…" : type === "inquiry" ? "문의 제출하기" : type === "issue" ? "신고하기" : "분실 신고하기"}
        </button>
      </form>
    )}
    {failure && <div className="mt-4"><Notice error>{failure}</Notice></div>}
  </Dialog>;
}
