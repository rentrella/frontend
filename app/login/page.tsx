import { cookies } from "next/headers";
import LoginForm from "./login-form";

export default async function LoginPage() {
  return <LoginForm hasSession={(await cookies()).has("rentrella-refresh")} />;
}
