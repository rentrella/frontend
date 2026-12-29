import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "./student/student-scene.css";
import "./mole-theme.css";
import { LocaleProvider } from "./Locale";
import { ThemeProvider } from "./Theme";
import { localeCookie, localeFrom } from "./lib/locale";
import { themeCookie } from "./lib/theme";
import { translate } from "./lib/translate";
import ToastHost from "./Toast";
import SessionSync from "./SessionSync";

export async function generateMetadata(): Promise<Metadata> {
  const locale = localeFrom((await cookies()).get(localeCookie)?.value);
  return {
    title: "Rentrella",
    description: translate(locale, "교내 우산 대여 현황을 확인하고 우산을 대여하거나 반납하세요."),
    icons: { icon: "/design/logo.svg" },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const store = await cookies();
  const locale = localeFrom(store.get(localeCookie)?.value);
  const initialTheme = store.get(themeCookie)?.value === "mole" ? "mole" : "standard";
  return (
    <html lang={locale} className="h-full antialiased">
      <body className="min-h-full flex flex-col"><LocaleProvider initialLocale={locale}><ThemeProvider initialTheme={initialTheme}>{children}<ToastHost /></ThemeProvider></LocaleProvider><SessionSync /></body>
    </html>
  );
}
