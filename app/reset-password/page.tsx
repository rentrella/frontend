import PasswordForm from "../auth/PasswordForm";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return <PasswordForm fromSettings={from === "settings"} />;
}
