import { useState } from "react";
import { styles } from "@parivaar/ui";
import {
  downloadMediaUrl,
  printMediaUrl,
  scanDownloadFilename,
} from "../utils/mediaScanActions";

const IconDownload = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const IconPrint = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

type Props = {
  mediaUrl: string;
  scanPath: string;
  /** Used for downloaded file name, e.g. admission-application-scan */
  fileStem: string;
  examId?: number;
  printTitle: string;
  isPdf: boolean;
};

export function StudentDocScanMediaActions({
  mediaUrl,
  scanPath,
  fileStem,
  examId,
  printTitle,
  isPdf,
}: Props) {
  const [busy, setBusy] = useState<"download" | "print" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onDownload() {
    setError(null);
    setBusy("download");
    try {
      const filename = scanDownloadFilename(fileStem, scanPath, examId);
      await downloadMediaUrl(mediaUrl, filename);
    } catch {
      setError("Download failed.");
    } finally {
      setBusy(null);
    }
  }

  async function onPrint() {
    setError(null);
    setBusy("print");
    try {
      await printMediaUrl(mediaUrl, { title: printTitle, isPdf });
    } catch {
      setError("Print failed. Allow pop-ups for this site and try again.");
    } finally {
      setBusy(null);
    }
  }

  const disabled = busy !== null;
  const btnStyle = {
    ...styles.btnIcon,
    minWidth: 44,
    minHeight: 44,
    padding: 10,
    justifyContent: "center" as const,
    opacity: disabled ? 0.45 : 1,
    cursor: disabled ? ("not-allowed" as const) : ("pointer" as const),
  };

  const downloadLabel = busy === "download" ? "Downloading" : "Download";
  const printLabel = busy === "print" ? "Opening print" : "Print";

  return (
    <div className="student-doc-scan-actions-wrap">
      <div className="student-doc-scan-actions" role="group" aria-label="Scan file actions">
        <button
          type="button"
          style={btnStyle}
          disabled={disabled}
          title={downloadLabel}
          aria-label={downloadLabel}
          aria-busy={busy === "download" ? true : undefined}
          onClick={() => void onDownload()}
        >
          <IconDownload />
        </button>
        <button
          type="button"
          style={btnStyle}
          disabled={disabled}
          title={printLabel}
          aria-label={printLabel}
          aria-busy={busy === "print" ? true : undefined}
          onClick={() => void onPrint()}
        >
          <IconPrint />
        </button>
      </div>
      {error && <p className="student-doc-scan-actions-error">{error}</p>}
    </div>
  );
}