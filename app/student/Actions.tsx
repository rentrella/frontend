import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, errorMessage } from "../lib/api";
import { device, lockReasons, lossCategories, type LossCategory, type Slot } from "../lib/models";
import { Dialog, Notice } from "../ui";
import { notify } from "../Toast";
import { loadPushConfig, unregisterWebPush } from "../lib/web-push";
import { moleName, MolePortrait } from "./Umbrellas";

export type Action =
  | { type: "inquiry" | "logout" }
  | { type: "rent" | "return" | "loss"; id: number }
  | { type: "issue"; slots: Slot[] };

const titles = {
  inquiry: "문의하기", logout: "로그아웃 하기",
  rent: "우산 대여", return: "우산 반납", loss: "분실 신고", issue: "고장·빈 칸 신고",
};

export function LogoutDialog({ close }: { close: () => void }) {
  const router = useRouter();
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
          // Remove this browser's registration while the session is still valid.
          await loadPushConfig().then(unregisterWebPush).catch(() => {});
          await api("auth/logout", "POST");
          notify("로그아웃했어요.");
          router.replace("/login");
        } catch (err) {
          setError(errorMessage(err));
          setBusy(false);
        }
      }}>로그아웃</button>
    </div>
  </Dialog>;
}

export default function Actions({ action, close, submit, busy, failure, inquiryActions, mole = false }: {
  action: Action; close: () => void;
  submit: (path: string, method: "POST" | "PATCH", body: unknown, success: string) => Promise<void>;
  busy: boolean; failure: string; inquiryActions?: ReactNode; mole?: boolean;
}) {
  const [content, setContent] = useState("");
  const [slot, setSlot] = useState(() => action.type === "issue" ? action.slots[0].deviceId : 0);
  const [reason, setReason] = useState<keyof typeof lockReasons>("BROKEN");
  const [category, setCategory] = useState<LossCategory | null>(null);
  const { type } = action;
  if (type === "logout") return <LogoutDialog close={close} />;
  const rentalAction = action.type === "rent" || action.type === "return" ? action : null;
  return <Dialog wide={type === "inquiry" || type === "issue"} appearance={rentalAction && mole ? "scroll" : undefined}
    title={rentalAction && mole ? `${moleName(rentalAction.id)}의 우산을 ${type === "rent" ? "빌리겠습니까?" : "돌려주시겠습니까?"}` : titles[type]}
    onClose={close} busy={busy}>
    {inquiryActions}
    {rentalAction && <div className={mole ? "mole-scroll-content" : undefined}>
      {!mole && <p className="mb-4">{device(rentalAction.id)}을 {type === "rent" ? "대여" : "반납"}하시겠어요?</p>}
      <div className={mole ? "mole-scroll-actions" : "grid grid-cols-2 gap-2"}>
        <button type="button" className={mole ? undefined : "secondary"} disabled={busy} onClick={close}>취소</button>
        <button type="button" className={mole ? undefined : type === "rent" ? "primary rental-confirm" : "primary"} disabled={busy} onClick={() =>
          submit(type === "rent" ? "umbrella/rental" : "umbrella/return", "POST",
            { deviceId: rentalAction.id }, `${titles[type]} 요청을 접수했어요. 우산 칸을 확인해 주세요.`)}>
          {busy ? "처리 중…" : type === "rent" ? "대여하기" : "반납하기"}
        </button>
      </div>
      {mole && <MolePortrait id={rentalAction.id} />}
    </div>}
    {(type === "inquiry" || type === "loss" || type === "issue") && (
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (type === "inquiry") void submit("inquiry", "POST", { content: content.trim() }, "문의를 접수했어요. 마이페이지에서 답변을 확인할 수 있어요.");
        if (type === "loss" && category) void submit("umbrella/loss-reports", "POST",
          { rentalId: action.id, category, description: lossCategories[category] + " 분실" }, "분실 신고를 접수했어요.");
        if (type === "issue") void submit("inquiry", "POST",
          { content: `[고장·빈 칸 신고] ${device(slot)} · ${lockReasons[reason]}\n${content.trim()}`.trim() },
          "고장·빈 칸 신고를 접수했어요. 마이페이지에서 답변을 확인할 수 있어요.");
      }}>
        {type === "inquiry" && <p className="caption">우산 대여, 반납, 서비스 이용 중 궁금한 내용을 남겨주세요.</p>}
        {type === "loss" && <fieldset disabled={busy}>
          <legend className="text-sm font-medium">무엇을 분실했나요?</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(Object.keys(lossCategories) as LossCategory[]).map(value =>
              <label key={value} className="control flex cursor-pointer items-center gap-2">
                <input type="radio" name="loss-category" checked={category === value}
                  onChange={() => setCategory(value)} />
                {lossCategories[value]} 분실
              </label>,
            )}
          </div>
        </fieldset>}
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
        {type !== "loss" && <label className="block text-sm font-medium">
          {type === "inquiry" ? "문의 내용" : "추가 설명 (선택)"}
          <textarea className="control mt-2 block min-h-32 shadow-[0_3px_4px_#d9e1ec]"
            required={type !== "issue"} value={content} onChange={e => setContent(e.target.value)}
            maxLength={type === "issue" ? 255 : 2000}
            placeholder={type === "inquiry" ? "문의할 내용을 입력해 주세요." : "상황을 설명해 주세요."} />
        </label>}
        <button className="primary w-full" disabled={busy || (type === "loss" && !category) || (type === "inquiry" && !content.trim())}>
          {busy ? "처리 중…" : type === "inquiry" ? "문의 제출하기" : type === "issue" ? "신고하기" : "분실 신고하기"}
        </button>
      </form>
    )}
    {failure && <Notice error>{failure}</Notice>}
  </Dialog>;
}
