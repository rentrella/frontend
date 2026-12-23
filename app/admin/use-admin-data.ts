"use client";

import { useEffect } from "react";
import { useResource } from "../lib/use-resource";
import { alertAge, loadAlerts, loadProfile, studentAge } from "../student/student-data";
import { adminAge, loadAdminInquiries, loadAdminReports, loadAdminSlots, loadEvents, loadOverdue, loadRentals,
  type AdminData } from "./admin-data";

type Tab = "대시보드" | "대여 학생" | "잠금 제어" | "로그 확인" | "문의 관리" | "분실 신고";
type Key = keyof AdminData;

export function useAdminData(tab: Tab) {
  const profile = useResource(loadProfile, studentAge, true, studentAge);
  const authorized = profile.data?.role === "ADMIN";
  const alerts = useResource(loadAlerts, alertAge, authorized, alertAge);
  const inboxAge = 10_000;
  const dashboard = tab === "대시보드";
  const rentals = useResource(loadRentals, adminAge, authorized && (dashboard || tab === "대여 학생"), adminAge);
  const overdue = useResource(loadOverdue, adminAge, authorized && (dashboard || tab === "대여 학생"), adminAge);
  const showSlots = authorized && (dashboard || tab === "잠금 제어" || tab === "대여 학생");
  const slots = useResource(loadAdminSlots, adminAge, showSlots, adminAge);
  const reloadSlots = slots.reload;
  const awaitingClose = showSlots && slots.data?.some(slot => slot.managed && slot.closing);
  useEffect(() => {
    if (!awaitingClose) return;
    const timer = window.setInterval(() => { if (!document.hidden) void reloadSlots(); }, 3000);
    return () => window.clearInterval(timer);
  }, [awaitingClose, reloadSlots]);
  const inquiries = useResource(loadAdminInquiries, inboxAge, authorized, inboxAge);
  const events = useResource(loadEvents, adminAge, authorized && (dashboard || tab === "로그 확인"), adminAge);
  const reports = useResource(loadAdminReports, inboxAge, authorized, inboxAge);
  const resources = { rentals, overdue, slots, inquiries, events, reports };
  const data: AdminData = {
    rentals: rentals.data ?? [], overdue: overdue.data ?? [], slots: slots.data ?? [],
    inquiries: inquiries.data ?? [], events: events.data ?? [], reports: reports.data ?? [],
  };
  const ready = (key: Key) => resources[key].data !== undefined;
  const error = (key: Key) => resources[key].error;
  const enabledKeys: Key[] = dashboard ? ["rentals", "overdue", "slots", "events"]
    : tab === "대여 학생" ? ["rentals", "overdue", "slots"] : tab === "잠금 제어" ? ["slots"]
    : tab === "로그 확인" ? ["events"] : [];
  const reload = () => Promise.all([inquiries.reload(), reports.reload(), ...enabledKeys.map(key => resources[key].reload())]);
  return { profile, alerts, authorized, data, ready, error, reload, reloadSlots: slots.reload };
}
