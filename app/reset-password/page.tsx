import { Suspense } from "react";
import ResetPassword from "./reset-password";
import NavigationLoading from "../navigation-loading";

export default function ResetPasswordPage() {
  return <Suspense fallback={<NavigationLoading />}><ResetPassword /></Suspense>;
}
