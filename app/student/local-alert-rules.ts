import { asDate, type Rental } from "../lib/models";

export function dueReminder(rental: Rental | undefined, now: number) {
  if (!rental?.hasRental || rental.rentalId == null || rental.deviceId == null || !rental.rentedAt || !rental.dueAt || !["RENTING", "OVERDUE"].includes(rental.status)) return undefined;
  const due = asDate(rental.dueAt).getTime();
  if (!Number.isFinite(due) || now < due - 86400000) return undefined;
  return { key: "due:" + rental.deviceId + ":" + rental.rentedAt, at: new Date(due - 86400000).toISOString() };
}
