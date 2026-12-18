import type { ReactNode } from "react";

import { MarketingFooter } from "../../_components/marketing-footer";

export default function ReportLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <MarketingFooter />
    </>
  );
}
