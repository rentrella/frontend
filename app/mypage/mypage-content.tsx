"use client";

import { useSearchParams } from "next/navigation";
import Dashboard from "../student/Dashboard";
import Account from "../student/Account";

export default function MyPageContent() {
  const tab = useSearchParams().get("tab");
  const section = tab === "alerts" || tab === "history" ? tab : "profile";
  return <Dashboard accountScreen={Account} tab={section} />;
}
