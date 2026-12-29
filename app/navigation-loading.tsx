"use client";

import { useT } from "./Locale";

export default function NavigationLoading({ account = false }: { account?: boolean }) {
  const t = useT();
  return <div className="navigation-loading" aria-busy="true" role="status" aria-label={t("화면을 불러오는 중")}>
    <div className="navigation-loading-header" aria-hidden="true">
      <span className="navigation-loading-logo" />
      <span className="navigation-loading-wordmark" />
    </div>
    <div className={account ? "navigation-loading-account" : "navigation-loading-form"} aria-hidden="true">
      <i /><i /><i />
    </div>
    <span className="sr-only">{t("화면을 불러오는 중이에요.")}</span>
  </div>;
}
