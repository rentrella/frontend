import type { Metadata } from "next";
import "./globals.css";
import ToastHost from "./Toast";
import SessionSync from "./SessionSync";

export const metadata: Metadata = {
  title: "Rentrella",
  description: "교내 우산 대여 현황을 확인하고 우산을 대여하거나 반납하세요.",
  icons: { icon: "/design/logo.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}<ToastHost /><SessionSync /></body>
    </html>
  );
}
