import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { device, lockReasons, lossCategories, type LossCategory, type Slot } from "../lib/models";
import { Dialog, Icon, Notice } from "../ui";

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
    <p className="mb-4 text-[#6b7280]">Rentrella 계정을 로그아웃 하시겠어요?</p>
    <Notice error>{error}</Notice>
    <div className="dialog-actions">
      <button className="secondary" disabled={busy} onClick={close}>돌아가기</button>
      <button className="danger" disabled={busy} onClick={async () => {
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
  const [describing, setDescribing] = useState(false);
  const { type } = action;
  if (type === "logout") return <LogoutDialog close={close} />;
  if (type === "loss" && !describing) {
    return <Dialog title={titles.loss} onClose={close}>
      <fieldset>
        <legend className="mb-4 text-[13px] leading-normal text-[#6b7280]">잃어버린 물건을 선택해주세요.</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {(Object.keys(lossCategories) as LossCategory[]).map(key =>
            <label key={key} className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border bg-white pt-[21px] pb-[17px] text-[15px] leading-[1.4] font-bold border-[#d9e1ec] has-checked:border-[#5daeea] has-checked:bg-[#e8f3fd] has-checked:ring-1 has-checked:ring-inset has-checked:ring-[#5daeea]">
              <span className={`grid size-[52px] place-items-center rounded-xl ${key === "KEY" ? "bg-[#f59e0b]" : "bg-[#5daeea]"}`}>
                <Icon name={key === "KEY" ? "lost-key" : "ready"} className="size-7" />
              </span>
              {lossCategories[key]}
              <input className="size-5 appearance-none rounded-full border border-[#9aa8bc] checked:border-2 checked:border-[#5daeea] checked:bg-[#5daeea] checked:shadow-[inset_0_0_0_3px_#e8f3fd] focus-visible:outline-2 focus-visible:outline-blue-600"
                type="radio" name="category" checked={category === key} onChange={() => setCategory(key)} />
            </label>)}
        </div>
      </fieldset>
      <div className="dialog-actions mt-4">
        <button className="secondary" onClick={close}>취소</button>
        <button className="danger" onClick={() => setDescribing(true)}>신고하기</button>
      </div>
    </Dialog>;
  }
  return <Dialog wide={type === "issue"} title={titles[type]} onClose={close} busy={busy}>
    {(type === "rent" || type === "return") && <>
      <p className="mb-1 text-gray-700"><strong className="text-xl leading-normal font-medium text-[#5daeea]">{device(action.id)}</strong>를 {type === "rent" ? "대여" : "반납"}하시겠어요?</p>
      <p className="mb-4 text-[#6b7280]">{type === "rent" ? "분실 시 변상 책임이 있습니다." : "대여한 칸에 우산과 열쇠를 반납해 주세요."}</p>
      <div className="dialog-actions">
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
        {type === "inquiry" && <p className="text-[13px] leading-normal text-[#6b7280]">우산 대여, 반납, 서비스 이용 중 궁금한 내용을 남겨주세요.</p>}
        {type === "loss" && <p className="text-sm text-[#6b7280]">{lossCategories[category]} 분실 신고를 접수하려면 경위를 입력해 주세요.</p>}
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
        <label className="block text-sm font-semibold">
          {type === "inquiry" ? "문의 내용" : type === "issue" ? "추가 설명 (선택)" : "분실 경위"}
          <textarea className={`control mt-2 block shadow-[0_2px_4px_#d9e1ec] placeholder:text-[#6b7280] ${type === "loss" ? "min-h-24" : "min-h-[140px] resize-none bg-[#eef2f7] px-3 font-normal"}`}
            required={type !== "issue"} value={content} onChange={e => {
              const value = e.target.value;
              e.target.setCustomValidity(type !== "issue" && value && !value.trim() ? "내용을 입력해 주세요." : "");
              setContent(value);
            }}
            maxLength={type === "issue" ? 255 : type === "loss" ? 1000 : 2000}
            placeholder={type === "inquiry" ? "문의할 내용을 입력해 주세요." : "상황을 설명해 주세요."} />
        </label>
        <p className="-mt-2 text-right text-[#9aa8bc]">{content.length} / {type === "issue" ? 255 : type === "loss" ? 1000 : 2000}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" disabled={busy} onClick={type === "loss" ? () => setDescribing(false) : close}>{type === "loss" ? "돌아가기" : "취소"}</button>
          <button className={type === "loss" ? "danger" : "primary"} disabled={busy || (type === "loss" && !content.trim())}>
            {busy ? "처리 중…" : type === "inquiry" ? "문의 제출하기" : "신고하기"}
          </button>
        </div>
      </form>
    )}
    {failure && <div className="mt-4"><Notice error>{failure}</Notice></div>}
  </Dialog>;
}
