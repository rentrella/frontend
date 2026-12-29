import { useState } from "react";
import { api, ApiError, errorMessage } from "../lib/api";
import { useResource } from "../lib/use-resource";
import { loadMessageRecipients } from "./admin-data";
import { device, isSlotLocked, lockReasons, lossStatus, type Inquiry, type LossReport, type Slot } from "../lib/models";
import { Dialog } from "../ui";
import InquiryThread from "../InquiryThread";
import { useT, type Translate } from "../Locale";

export type RentalLog = {
  id: number; userId: number; studentNumber: string | null; deviceId: number;
  rentedAt: string; returnedAt: string | null; rentalMinutes: number;
};
export type Late = {
  rentalId: number; userId: number; studentNumber: string | null; deviceId: number;
  overdueSince: string; overdueMinutes: number; reviewedAt: string | null; reviewNote: string | null;
};
export type RentalEvent = { logId: number; userId: number; deviceId: number; status: string; createdAt: string };

export type Operation =
  | { type: "sync" }
  | { type: "message"; userId?: number; text?: string }
  | { type: "ban"; userId?: number }
  | { type: "all"; locked: boolean }
  | { type: "open" | "close"; deviceId: number }
  | { type: "lock" | "release"; slot: Slot }
  | { type: "review" | "remind"; item: Late }
  | { type: "answer" | "complete"; item: Inquiry }
  | { type: "loss"; item: LossReport };

const titles = {
  sync: "학생 정보 동기화", message: "수동 메시지 전송", ban: "학생 대여 제한",
  open: "우산 칸 강제 열기", close: "우산 칸 강제 닫기", release: "관리 해제",
  review: "연체 처리 기록", remind: "반납 알림 전송", answer: "문의 답변", complete: "문의 완료", loss: "분실 신고 처리",
};

export function lockActionLabel(slot: Slot) {
  return isSlotLocked(slot) ? "잠금 해제" : slot.status === "RENTED" ? "즉시 잠금" : "잠금";
}

async function perform(op: Operation, data: FormData, t: Translate) {
  const value = (key: string) => String(data.get(key) ?? "").trim();
  const userId = Number(value("userId"));
  const note = value("note");
  switch (op.type) {
    case "sync": {
      const result = await api<{ syncedCount: number }>("admin/students/sync", "POST");
      return t("학생 {count}명의 정보를 동기화했습니다.", { count: result.syncedCount });
    }
    case "message": await api("admin/message", "POST", { userId, text: note }); break;
    case "ban": await api("admin/lock/user", "PATCH", { userId, endBanned: value("date") }); break;
    case "all":
      await api("admin/lock/all", "PATCH", { locked: op.locked });
      return t(op.locked ? "전체 잠금 적용 (대여 중인 칸은 반납 후 잠금)" : "전체 잠금 및 반납 후 잠금 예약 해제");
    case "open":
    case "close":
      await api(`admin/${op.type}`, "PATCH", { deviceId: op.deviceId });
      return t(op.type === "open" ? "{device} 열기 요청을 보냈습니다." : "{device} 닫기 요청을 보냈습니다.", { device: device(op.deviceId) });
    case "release": {
      const slots = await api<Slot[]>("umbrella/slots");
      const current = slots.find(row => row.deviceId === op.slot.deviceId);
      if (!current?.managed || current.closing) {
        throw new ApiError(current?.closing ? "문이 닫히는 중입니다. 닫힌 뒤 다시 확인해 주세요."
          : "관리 상태가 바뀌었습니다. 새로고침 후 확인해 주세요.", 409);
      }
      await api("admin/release", "PATCH", { deviceId: op.slot.deviceId });
      return t("{device} 관리를 해제했습니다.", { device: device(op.slot.deviceId) });
    }
    case "lock":
      if (isSlotLocked(op.slot)) {
        await api("admin/lock/umbrella", "PATCH", { deviceId: op.slot.deviceId, locked: false });
      } else {
        await api(`umbrella/slots/${op.slot.deviceId}/lock`, "POST", { reason: value("reason"), note });
      }
      return t("{device} {action}", { device: device(op.slot.deviceId), action: lockActionLabel(op.slot) });
    case "remind": await api(`admin/rentals/${op.item.rentalId}/remind`, "POST"); break;
    case "review": await api(`admin/rentals/${op.item.rentalId}/overdue`, "PATCH", { note }); break;
    case "answer": await api(`admin/inquiry/${op.item.id}/answer`, "PUT", { content: note }); break;
    case "complete": await api("admin/inquiry/complete", "PATCH", { id: op.item.id }); break;
    case "loss": await api(`admin/umbrella/loss-reports/${op.item.id}`, "PATCH", { status: value("status"), note }); break;
  }
  return t("{title} 요청을 처리했습니다.", { title: titles[op.type] });
}

export function OperationDialog({ operation: op, close, done }: {
  operation: Operation; close: () => void; done: (message: string) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("IN_PROGRESS");
  const { type } = op;
  const recipients = useResource(loadMessageRecipients, 0, type === "message");
  const [recipientId, setRecipientId] = useState(type === "message" ? op.userId : undefined);
  const recipient = recipients.data?.find(student => student.userId === recipientId);
  const [doorChecked, setDoorChecked] = useState(false);
  const canSend = type === "release" ? doorChecked && !op.slot.closing
    : type !== "message" || (!!recipient && !recipients.error);
  const unlocking = type === "lock" && isSlotLocked(op.slot);
  const title = type === "all" ? (op.locked ? "전체 잠금" : "전체 해제")
    : type === "lock" ? lockActionLabel(op.slot) : titles[type];
  const closing = type === "loss" && status === "RESOLVED";
  const optional = (type === "loss" && !closing) || type === "lock";
  const noteLabel = type === "review" ? "처리 메모" : type === "answer" ? "답변 내용" :
    type === "message" ? "메시지" : closing ? "종결 사유" : type === "loss" || (type === "lock" && !unlocking) ? "메모 (선택)" : null;
  return <Dialog title={title} wide busy={busy} onClose={close}>
    <form className="space-y-4 text-sm" onSubmit={async event => {
      event.preventDefault();
      if (busy || !canSend) return;
      const data = new FormData(event.currentTarget);
      if (noteLabel && !optional && !String(data.get("note") || "").trim()) {
        setError(closing ? "종결 사유를 입력해 주세요." : "내용을 입력해 주세요."); return;
      }
      setBusy(true);
      try { done(await perform(op, data, t)); }
      catch (err) {
        if (type === "release") setDoorChecked(false);
        setError(errorMessage(err));
        setBusy(false);
      }
    }}>
      {type === "sync" && <p>{t("학교의 최신 학적 정보로 전체 학생 정보를 갱신합니다.")}</p>}
      {type === "message" && <div className="space-y-2">
        <label className="block font-semibold" htmlFor="message-recipient">{t("받는 학생")}</label>
        <select id="message-recipient" name="userId" required
          className="control disabled:bg-slate-50 disabled:text-slate-500"
          disabled={busy || !!recipients.error || !recipients.data?.length}
          value={recipient?.userId ?? ""}
          onChange={event => { setRecipientId(Number(event.target.value)); setError(""); }}>
          <option value="" disabled>{recipients.error ? t("학생 목록을 불러오지 못했어요")
            : !recipients.data ? t("학생 목록을 불러오는 중…")
            : !recipients.data.length ? t("등록된 학생이 없어요") : t("학번 · 이름 선택")}</option>
          {recipients.data?.map(student => <option key={student.userId} value={student.userId}>
            {student.studentNumber || t("학번 미등록")} · {student.name}{student.registered === false ? t(" (미가입)") : ""}
          </option>)}
        </select>
        {recipients.error || recipients.data?.length === 0 ? <div className="flex items-center justify-between gap-2 text-sm">
          <p role="status">{t(recipients.error || "대여 학생 화면에서 학생 정보를 동기화해 주세요.")}</p>
          <button type="button" className="action-link shrink-0" onClick={recipients.reload}>{t("다시 시도")}</button>
        </div> : recipients.data && recipientId && !recipient
          ? <p role="alert" className="text-amber-800">{t("기존 수신자가 목록에 없습니다. 받는 학생을 다시 선택해 주세요.")}</p>
          : null}
      </div>}
      {type === "ban" &&
        <label className="block">{t("사용자 ID")}
          <input className="control mt-2" name="userId" type="number" min="1" required defaultValue={op.userId} />
        </label>}
      {type === "ban" && <label className="block">{t("대여 제한 종료일 (해당 날짜까지 제한)")}
        <input className="control mt-2" type="date" name="date" required />
        <span className="caption">{t("제한을 해제하려면 어제 또는 그 이전 날짜를 선택하세요.")}</span>
      </label>}
      {type === "all" && (op.locked
        ? <p>{t("대여 가능한 칸을 모두 잠글까요? 대여 중인 칸은 반납 후 잠기며 기존 개별 잠금은 유지됩니다.")}</p>
        : <div className="space-y-3">
          <p>{t("모든 칸의 잠금을 해제하고 반납 후 잠금 예약을 취소할까요?")}</p>
          <p className="rounded-xl bg-amber-50 p-3 leading-relaxed text-amber-900">{t("고장이나 점검으로 따로 잠근 칸도 잠금이 풀립니다. 관리 중인 칸은 별도로 관리 해제를 해야 합니다.")}</p>
        </div>)}
      {type === "release" && <div className="space-y-3 leading-relaxed">
        <p><strong>{t(device(op.slot.deviceId))}</strong> {t("칸의 관리를 끝낼까요?")}</p>
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{t("관리 해제는 문을 닫지 않습니다. 열려 있다면 취소하고 먼저 강제 닫기를 눌러 주세요.")}</p>
        {isSlotLocked(op.slot) && <p>{t("이 칸은 잠겨 있습니다. 학생이 이용하려면 잠금도 별도로 해제해 주세요.")}</p>}
        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input type="checkbox" className="size-5" required checked={doorChecked} disabled={busy}
            onChange={event => setDoorChecked(event.target.checked)} />{t("문이 닫힌 것을 확인했습니다.")}
        </label>
      </div>}
      {(type === "open" || type === "close") && <div className="space-y-3 leading-relaxed">
        <p><strong>{t(device(op.deviceId))}</strong> {t(type === "open" ? "칸의 문을 지금 열까요?" : "칸의 문을 지금 닫을까요?")}</p>
        <p>{t("학생의 대여 기록과 잠금 상태는 유지됩니다. 이 칸에서 대기 중인 명령은 취소됩니다.")}</p>
        <p>{t("관리 해제를 하기 전까지 학생은 이 칸에서 대여·반납할 수 없습니다.")}</p>
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{type === "open"
          ? t("강제로 연 문은 자동으로 닫히지 않습니다. 확인 후 강제 닫기를 선택하세요.")
          : t("문에 손이나 물건이 끼지 않도록 주변을 확인한 후 닫아 주세요.")}</p>
      </div>}
      {type === "lock" && <p>{t(unlocking ? "{device} 칸의 잠금을 해제할까요?" : "{device} 칸의 잠금을 설정할까요?", { device: device(op.slot.deviceId) })}</p>}
      {type === "lock" && op.slot.managed && <p className="rounded-xl bg-violet-50 p-3 text-violet-900">{t("잠금을 변경해도 관리 중 상태는 유지됩니다. 관리를 끝낼 때는 관리 해제를 따로 눌러 주세요.")}</p>}
      {type === "lock" && op.slot.status === "RENTED" && <p className="rounded-xl bg-amber-50 p-3 leading-relaxed text-amber-900">
        {t("대여 기록은 유지되며 지금부터 잠금을 해제할 때까지 학생이 반납할 수 없습니다. 열린 문을 닫으려면 강제 닫기를 선택하세요.")}
      </p>}
      {type === "lock" && unlocking && op.slot.rentalStatus && !op.slot.managed && <p>{t("대여는 유지되고 학생이 다시 반납할 수 있습니다.")}</p>}
      {type === "lock" && !unlocking &&
        <label className="block">{t("잠금 사유")}<select name="reason" className="control mt-2">
          {Object.entries(lockReasons).filter(([k]) => k !== "ALL_LOCKED").map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select></label>}
      {(type === "remind" || type === "review") && <p>{t("사용자 {userId} · {device}", { userId: op.item.userId, device: device(op.item.deviceId) })}
        {type === "remind" && t(" 반납 요청 알림을 보냅니다.")}</p>}
      {(type === "answer" || type === "complete") && <InquiryThread item={op.item} admin editing={type === "answer"} />}
      {type === "loss" && <>
        <p>{t(op.item.description)}</p>
        <label className="block">{t("처리 상태")}<select className="control mt-2" name="status" value={status}
          onChange={event => { setStatus(event.target.value); setError(""); }}>
          <option value="IN_PROGRESS">{t(lossStatus.IN_PROGRESS)}</option>
          <option value="RESOLVED">{t(lossStatus.RESOLVED)}</option>
        </select></label>
        {closing && <p className="caption">{t("처리를 완료하면 다시 열거나 수정할 수 없습니다.")}</p>}
      </>}
      {type === "lock" && noteLabel && <p className="caption">{t("메모는 학생 화면에 잠금 안내로 표시됩니다.")}</p>}
      {noteLabel && <label className="block">{t(noteLabel)}
        <textarea name="note" className="control mt-2 min-h-28" required={!optional}
          defaultValue={type === "message" ? op.text : type === "answer" ? op.item.answer ?? "" : type === "review" ? op.item.reviewNote ?? "" :
            type === "loss" ? op.item.resolutionNote ?? "" : ""}
          maxLength={type === "answer" ? 2000 : type === "lock" ? 255 : 1000} />
      </label>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{t(error)}</p>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="secondary" onClick={close} disabled={busy}>{t("취소")}</button>
        <button className="primary" disabled={busy || !canSend}>{busy ? t("처리 중…") : t(title)}</button>
      </div>
    </form>
  </Dialog>;
}
