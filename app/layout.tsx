import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "./student/student-scene.css";
import "./mole-theme.css";
import { ThemeProvider } from "./Theme";
import { themeCookie } from "./lib/theme";
import ToastHost from "./Toast";
import SessionSync from "./SessionSync";

export const metadata: Metadata = {
  title: "Rentrella",
  description: "교내 우산 대여 현황을 확인하고 우산을 대여하거나 반납하세요.",
  icons: { icon: "/design/logo.svg" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialTheme = (await cookies()).get(themeCookie)?.value === "mole" ? "mole" : "standard";
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col"><ThemeProvider initialTheme={initialTheme}>{children}<ToastHost /></ThemeProvider><SessionSync /></body>
    </html>
  );
}
