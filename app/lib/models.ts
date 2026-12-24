export type Profile = {
  name: string; email: string; role: "USER" | "ADMIN"; rentalCount: number;
  notificationsEnabled: boolean; hasRental: boolean; grade: number | null; classNumber: number | null;
  number: number | null; registeredAt: string | null;
};

export type DoorMotion = {
  opening?: boolean;
  closing?: boolean;
  closesAt?: string | null;
};

export const doorMoving = (door?: DoorMotion) => !!(door?.opening || door?.closing);

export type Rental = DoorMotion & {
  hasRental: boolean; rentalId: number | null; deviceId: number | null;
  status: "AVAILABLE" | "RENTING" | "OVERDUE" | "UNAVAILABLE";
  rentedAt: string | null; dueAt: string | null; locked: boolean;
  lockAvailableAt: string | null; unavailableReason: string | null;
  slotManaged?: boolean;
  totalCount: number; availableCount: number;
};

// rental.locked is the student's account restriction, which must still allow returns.
export function returnRestriction(rental: Rental) {
  if (!rental.hasRental) return null;
  if (rental.slotManaged) return {
    label: "관리 중", badge: "관리 중",
    message: "관리자가 이 칸을 관리 중이에요. 관리가 끝난 뒤 반납해 주세요.",
  };
  if (rental.unavailableReason === "SLOT_LOCKED") return {
    label: "관리자 잠금 중", badge: "잠김",
    message: "관리자가 칸을 잠갔어요. 반납하려면 관리자에게 문의해 주세요.",
  };
  return null;
}

export const lockReasons = {
  BROKEN: "우산 파손", NO_UMBRELLA: "우산 없음", MAINTENANCE: "점검 중",
  ALL_LOCKED: "전체 잠금", ETC: "기타",
};

export type Availability = { count: number; deviceIds: number[] };

export type Slot = DoorMotion & {
  deviceId: number; status: "AVAILABLE" | "RENTED" | "LOCKED";
  lockReason: keyof typeof lockReasons | null; lockNote: string | null;
  rentalStatus: "RENTED_BY_ME" | "RENTED_BY_OTHER" | "OVERDUE" | "RENTED" | null;
  message: string; rentalMessage: string | null; managed?: boolean;
};

// The server also reports a managed, otherwise available slot as LOCKED for older clients.
export function isSlotLocked(slot: Slot) {
  return slot.status === "LOCKED" && (!slot.managed || !!slot.lockReason || !!slot.rentalStatus);
}

export function slotMessage(slot: Slot) {
  if (slot.message?.trim()) return slot.message;
  if (slot.status === "AVAILABLE") return "대여 가능합니다.";
  if (slot.status === "LOCKED") return slot.lockNote?.trim() || lockReasons[slot.lockReason ?? "ETC"];
  if (slot.rentalMessage) return slot.rentalMessage;
  switch (slot.rentalStatus) {
    case "OVERDUE": return "반납 기한이 지났습니다.";
    case "RENTED_BY_ME": return "내가 대여 중입니다.";
    case "RENTED_BY_OTHER": return "다른 사용자가 대여 중입니다.";
    default: return "대여 중입니다.";
  }
}

export type Alarm = {
  id: number; type: string; message: string; createdAt: string; read: boolean;
  inquiryId?: number;
  localKey?: string; reportId?: number;
  deviceId?: number; rentedAt?: string; dueAt?: string; returnedAt?: string;
};

export type Inquiry = {
  id: number; userId: number; content: string; createdAt: string; completed: boolean;
  answer: string | null; answeredAt: string | null; completedAt?: string | null;
};

export const lossCategories = { UMBRELLA: "우산", KEY: "열쇠" };
export type LossCategory = keyof typeof lossCategories;

export type LossReport = {
  id: number; userId: number; deviceId: number; rentalId: number; description: string;
  category: LossCategory; status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  resolutionNote: string | null; createdAt: string; resolvedAt: string | null;
  reporter?: { name: string; studentNumber: string | null; email: string };
};

export const lossStatus = { OPEN: "접수", IN_PROGRESS: "처리 중", RESOLVED: "처리 완료" };

export const device = (id: number) => "우산 #" + String(id).padStart(2, "0");

export function asDate(value: string) {
  return new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + "+09:00");
}

export function dateTime(value?: string | null) {
  if (!value) return "—";
  const date = asDate(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(date);
}

export function koreanDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date).replace(/\. /, "년 ").replace(/\. /, "월 ").replace(/\.$/, "일");
}

export function duration(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  const hours = Math.floor(minutes / 60);
  return [hours >= 24 && Math.floor(hours / 24) + "일", hours % 24 > 0 && hours % 24 + "시간",
    minutes % 60 + "분"].filter(Boolean).join(" ");
}
