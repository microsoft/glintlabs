import type { ReactNode } from "react";

import { MarketingFooter } from "./marketing-footer";
import styles from "./public-site-shell.module.css";
import { SiteNavigation } from "./site-navigation";

export function PublicSiteHeader() {
  return <SiteNavigation variant="core" />;
}

export function PublicSiteFooter() {
  return <MarketingFooter />;
}

export function PublicSiteShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.site}>
      <PublicSiteHeader />
      {children}
      <PublicSiteFooter />
    </div>
  );
}
