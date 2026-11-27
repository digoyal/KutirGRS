import type { ReactNode } from "react";
import { ReportHubBackLink } from "./ReportHubBackLink";

/** Hub report pages: back link, title, and optional actions in one compact block. */
export function ReportPageHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <header className="grs-report-page-header">
      <div className="grs-report-page-header-main">
        <ReportHubBackLink />
        <h2 className="grs-page-title grs-report-page-title">{title}</h2>
        {actions ? <div className="grs-report-page-actions">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Re-export for legacy hub reports that wire custom CSV/print in the page header. */
export { ReportTableExportPrintActions as ReportCsvPrintActions } from "@parivaar/ui";
