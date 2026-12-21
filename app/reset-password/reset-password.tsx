"use client";

import { useSearchParams } from "next/navigation";
import PasswordForm from "../auth/PasswordForm";

export default function ResetPassword() {
  const params = useSearchParams();
  return <PasswordForm fromSettings={params.get("from") === "settings"} />;
}
