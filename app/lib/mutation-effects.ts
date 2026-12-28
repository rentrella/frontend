// Read endpoints affected by a successful write.
export function affectedReads(path: string): string[] {
  const key = path.split("?")[0];
  if (key === "profile/notifications") return ["profile"];
  if (key === "inquiry") return ["inquiry/me", "admin/inquiry"];
  if (key === "umbrella/loss-reports") return ["umbrella/loss-reports/me", "admin/umbrella/loss-reports"];
  if (key.startsWith("alarm/") && key !== "alarm/push-tokens") return ["alarm"];
  if (key === "umbrella/rental" || key === "umbrella/return" || key === "admin/lock/umbrella" || key === "admin/lock/all") {
    return ["umbrella/me", "umbrella", "umbrella/slots", "profile", "alarm",
      "admin/umbrella", "admin/umbrella/events", "admin/rentals/overdue"];
  }
  if (key.startsWith("admin/inquiry/")) return ["admin/inquiry", "inquiry/me", "alarm"];
  if (key.startsWith("admin/umbrella/loss-reports/")) return ["admin/umbrella/loss-reports", "umbrella/loss-reports/me", "alarm"];
  if (/^admin\/rentals\/\d+\/overdue$/.test(key)) return ["admin/rentals/overdue"];
  if (key === "admin/message" || /^admin\/rentals\/\d+\/remind$/.test(key)) return ["alarm"];
  if (key === "admin/students/sync") return ["profile", "admin/umbrella", "admin/rentals/overdue"];
  if (key === "admin/lock/user") return ["profile", "umbrella/me"];
  if (["admin/open", "admin/close", "admin/release"].includes(key) || /^umbrella\/slots\/\d+\/lock$/.test(key)) {
    return ["umbrella/slots", "umbrella", "umbrella/me"];
  }
  return [];
}
