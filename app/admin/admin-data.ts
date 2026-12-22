import { api } from "../lib/api";
import { prepareResource, resourceDependsOn } from "../lib/resource-cache";
import { loadProfile, studentAge } from "../student/student-data";
import type { Inquiry, LossReport, Slot } from "../lib/models";
import type { Late, RentalEvent, RentalLog } from "./operations";

export const adminAge = 30_000;
export function prepareAdmin() { prepareResource(loadProfile, studentAge); }
export function loadRentals() { return api<RentalLog[]>("admin/umbrella"); }
export function loadEvents() { return api<RentalEvent[]>("admin/umbrella/events"); }
export function loadOverdue() { return api<Late[]>("admin/rentals/overdue"); }
export function loadAdminInquiries() { return api<Inquiry[]>("admin/inquiry"); }
export function loadAdminSlots() { return api<Slot[]>("umbrella/slots"); }
export function loadAdminReports() { return api<LossReport[]>("admin/umbrella/loss-reports"); }

resourceDependsOn(loadRentals, ["admin/umbrella"]);
resourceDependsOn(loadEvents, ["admin/umbrella/events"]);
resourceDependsOn(loadOverdue, ["admin/rentals/overdue"]);
resourceDependsOn(loadAdminInquiries, ["admin/inquiry"]);
resourceDependsOn(loadAdminSlots, ["umbrella/slots"]);
resourceDependsOn(loadAdminReports, ["admin/umbrella/loss-reports"]);

export type AdminData = {
  rentals: RentalLog[]; events: RentalEvent[]; overdue: Late[];
  inquiries: Inquiry[]; slots: Slot[]; reports: LossReport[];
};
