import { KeyRound, Umbrella } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { device, lockReasons, lossCategories, type LossCategory, type Slot } from "../lib/models";
import { Dialog, Notice } from "../ui";

export type Action =
  | { type: "inquiry" | "logout" }
  | { type: "rent" | "return" | "loss"; id: number }
  | { type: "issue"; slots: Slot[] };

const titles = {
  inquiry: "문의하기", logout: "로그아웃 하기",
  rent: "우산 대여하기", return: "우산 반납하기", loss: "분실 신고", issue: "고장·빈 칸 신고",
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

export default function Actions({ action, close, submit, busy, failure }: {
  action: Action; close: () => void;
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
    {(type === "rent" || type === "return") && <>
      <p className="mb-2"><strong>{device(action.id)}</strong>을 {type === "rent" ? "대여" : "반납"}하시겠어요?</p>
      <p className="caption mb-5">{type === "rent" ? "분실 시 변상 책임이 있습니다." : "대여한 칸에 우산과 열쇠를 반납해 주세요."}</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="secondary" disabled={busy} onClick={close}>취소</button>
        <button className="primary" disabled={busy} onClick={() =>
          submit(type === "rent" ? "umbrella/rental" : "umbrella/return", "POST",
            { deviceId: action.id }, (type === "rent" ? "대여" : "반납") + " 요청을 접수했습니다. 우산 칸을 확인해 주세요.")}>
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
        {type === "loss" && <fieldset>
          <legend className="caption mb-4">잃어버린 물건을 선택해주세요.</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(Object.keys(lossCategories) as LossCategory[]).map(key => {
              const Glyph = key === "KEY" ? KeyRound : Umbrella;
              return <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-gray-200 py-5 text-[15px] font-semibold has-checked:border-[#1e88e5] has-checked:bg-sky-50" key={key}>
                <span className="grid size-[52px] place-items-center rounded-xl bg-[#5daeea] text-white"><Glyph size={28} strokeWidth={1.6} /></span>
                {lossCategories[key]}
                <input className="size-5 accent-[#1e88e5]" type="radio" name="category" checked={category === key} onChange={() => setCategory(key)} />
              </label>;
            })}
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
        <label className="block text-sm font-medium">
          {type === "inquiry" ? "문의 내용" : type === "issue" ? "추가 설명 (선택)" : "분실 경위"}
          <textarea className={`control mt-2 block shadow-[0_2px_4px_#d9e1ec] ${type === "loss" ? "min-h-16" : "min-h-32"}`}
            required={type !== "issue"} value={content} onChange={e => setContent(e.target.value)}
            maxLength={type === "issue" ? 255 : type === "loss" ? 1000 : 2000}
            placeholder={type === "inquiry" ? "문의할 내용을 입력해 주세요." : "상황을 설명해 주세요."} />
        </label>
        <p className="-mt-2 text-right text-xs text-gray-500">{content.length} / {type === "issue" ? 255 : type === "loss" ? 1000 : 2000}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" className="secondary" disabled={busy} onClick={close}>취소</button>
          <button className="primary px-2" disabled={busy || (type !== "issue" && !content.trim())}>
            {busy ? "처리 중…" : type === "inquiry" ? "문의 제출하기" : "신고하기"}
          </button>
        </div>
      </form>
    )}
    {failure && <div className="mt-4"><Notice error>{failure}</Notice></div>}
  </Dialog>;
}
