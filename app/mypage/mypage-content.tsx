"use client";

import { useSearchParams } from "next/navigation";
import Dashboard from "../student/Dashboard";

export default function MyPageContent() {
  const tab = useSearchParams().get("tab");
  const section = tab === "alerts" || tab === "history" ? tab : "profile";
  return <Dashboard account tab={section} />;
}
