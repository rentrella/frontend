import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { device, lockReasons, lossStatus, type Inquiry, type LossReport, type Slot } from "../lib/models";
import { Dialog, Notice } from "../ui";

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
  | { type: "open" | "close" | "lock"; slot: Slot }
  | { type: "review" | "remind"; item: Late }
  | { type: "answer" | "complete"; item: Inquiry }
  | { type: "loss"; item: LossReport };

const titles = {
  sync: "학생 정보 동기화", message: "수동 메시지 전송", ban: "학생 대여 제한",
  all: "전체 잠금 설정", open: "우산 칸 강제 열기", close: "우산 칸 강제 닫기", lock: "우산 칸 잠금 설정",
  review: "연체 처리 기록", remind: "반납 알림 전송", answer: "문의 답변", complete: "문의 완료", loss: "분실 신고 처리",
};

async function perform(op: Operation, data: FormData) {
  const value = (key: string) => String(data.get(key) ?? "").trim();
  const userId = Number(value("userId"));
  const note = value("note");
  switch (op.type) {
    case "sync": {
      const result = await api<{ syncedCount: number }>("admin/students/sync", "POST");
      return `학생 ${result.syncedCount}명의 정보를 동기화했습니다.`;
    }
    case "message": await api("admin/message", "POST", { userId, text: note }); break;
    case "ban": await api("admin/lock/user", "PATCH", { userId, endBanned: value("date") }); break;
    case "all": await api("admin/lock/all", "PATCH", { locked: op.locked }); break;
    case "open": await api("admin/open", "PATCH", { deviceId: op.slot.deviceId }); break;
    case "close": await api("admin/close", "PATCH", { deviceId: op.slot.deviceId }); break;
    case "lock":
      if (op.slot.status === "LOCKED") {
        await api("admin/lock/umbrella", "PATCH", { deviceId: op.slot.deviceId, locked: false });
      } else {
        await api(`umbrella/slots/${op.slot.deviceId}/lock`, "POST", { reason: value("reason"), note });
      }
      break;
    case "remind": await api(`admin/rentals/${op.item.rentalId}/remind`, "POST"); break;
    case "review": await api(`admin/rentals/${op.item.rentalId}/overdue`, "PATCH", { note }); break;
    case "answer": await api(`admin/inquiry/${op.item.id}/answer`, "PUT", { content: note }); break;
    case "complete": await api("admin/inquiry/complete", "PATCH", { id: op.item.id }); break;
    case "loss": await api(`admin/umbrella/loss-reports/${op.item.id}`, "PATCH", { status: value("status"), note }); break;
  }
  return titles[op.type] + " 요청을 처리했습니다.";
}

export function OperationDialog({ operation: op, close, done }: {
  operation: Operation; close: () => void; done: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("IN_PROGRESS");
  const { type } = op;
  const closing = type === "loss" && status === "RESOLVED";
  const optional = (type === "loss" && !closing) || type === "lock";
  const noteLabel = type === "review" ? "처리 메모" : type === "answer" ? "답변 내용" :
    type === "message" ? "메시지" : closing ? "종결 사유" : type === "loss" || (type === "lock" && op.slot.status !== "LOCKED") ? "메모 (선택)" : null;
  return <Dialog title={titles[type]} wide busy={busy} onClose={close}>
    <form className="space-y-4 text-sm" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(event.currentTarget);
      if (noteLabel && !optional && !String(data.get("note") || "").trim()) {
        setError(closing ? "종결 사유를 입력해 주세요." : "내용을 입력해 주세요."); return;
      }
      setBusy(true);
      try { done(await perform(op, data)); }
      catch (err) { setError(errorMessage(err)); setBusy(false); }
    }}>
      {type === "sync" && <p>학교의 최신 학적 정보로 전체 학생 정보를 갱신합니다.</p>}
      {(type === "message" || type === "ban") &&
        <label className="block">사용자 ID
          <input className="control mt-2" name="userId" type="number" min="1" required defaultValue={op.userId} />
        </label>}
      {type === "ban" && <label className="block">대여 제한 종료일 (해당 날짜까지 제한)
        <input className="control mt-2" type="date" name="date" required />
        <span className="caption">제한을 해제하려면 어제 또는 그 이전 날짜를 선택하세요.</span>
      </label>}
      {type === "all" && <p>{op.locked ? "사용 가능한 칸을 모두 잠급니다. 대여 중인 칸은 반납 후 잠깁니다." :
        "개별 고장·점검 잠금을 포함해 모든 칸의 잠금을 해제합니다."}</p>}
      {type === "open" && <p>{device(op.slot.deviceId)} 칸을 지금 열까요? 대여 중이거나 잠긴 칸도 열리며, 강제로 닫기 전까지 자동으로 닫히지 않습니다. 이 칸의 대기 중인 명령은 취소됩니다.</p>}
      {type === "close" && <p>{device(op.slot.deviceId)} 칸을 지금 닫을까요? 대여 중이거나 잠긴 칸도 닫히며, 대여 상태는 바뀌지 않습니다. 이 칸의 대기 중인 명령은 취소됩니다.</p>}
      {type === "lock" && <p>{device(op.slot.deviceId)} 칸의 잠금을 {op.slot.status === "LOCKED" ? "해제" : "설정"}할까요?</p>}
      {type === "lock" && op.slot.status !== "LOCKED" &&
        <label className="block">잠금 사유<select name="reason" className="control mt-2">
          {Object.entries(lockReasons).filter(([k]) => k !== "ALL_LOCKED").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>}
      {(type === "remind" || type === "review") && <p>사용자 {op.item.userId} · {device(op.item.deviceId)}
        {type === "remind" && " 반납 요청 알림을 보냅니다."}</p>}
      {(type === "answer" || type === "complete") && <p className="whitespace-pre-wrap">{op.item.content}</p>}
      {type === "loss" && <>
        <p>{op.item.description}</p>
        <label className="block">처리 상태<select className="control mt-2" name="status" value={status}
          onChange={event => { setStatus(event.target.value); setError(""); }}>
          <option value="IN_PROGRESS">{lossStatus.IN_PROGRESS}</option>
          <option value="RESOLVED">{lossStatus.RESOLVED}</option>
        </select></label>
        {closing && <p className="caption">처리를 완료하면 다시 열거나 수정할 수 없습니다.</p>}
      </>}
      {type === "lock" && noteLabel && <p className="caption">메모는 학생 화면에 잠금 안내로 표시됩니다.</p>}
      {noteLabel && <label className="block">{noteLabel}
        <textarea name="note" className="control mt-2 min-h-28" required={!optional}
          defaultValue={type === "message" ? op.text : type === "answer" ? op.item.answer ?? "" : type === "review" ? op.item.reviewNote ?? "" :
            type === "loss" ? op.item.resolutionNote ?? "" : ""}
          maxLength={type === "answer" ? 2000 : type === "lock" ? 255 : 1000} />
      </label>}
      <Notice error>{error}</Notice>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="secondary" onClick={close} disabled={busy}>취소</button>
        <button className="primary" disabled={busy}>{busy ? "처리 중…" : titles[type]}</button>
      </div>
    </form>
  </Dialog>;
}
