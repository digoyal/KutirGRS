/**
 * Admit Card tab: signed admit card scan upload (student_exams).
 */
import { useState } from "react";
import { mediaBase } from "../api/apiBase";
import { uploadAdmissionAdmitCardScan } from "../api/admissions";
import { StudentDocScanMediaActions } from "./StudentDocScanMediaActions";
import { StudentDocScanUploadControls } from "./StudentDocScanUploadControls";

const MEDIA_BASE = mediaBase();

type Props = {
  examId?: number;
  admitCardScan?: string | null;
  readOnly?: boolean;
  onScanUploaded?: (scanPath: string) => void;
};

export function AdmissionAdmitCardFormPanel({
  examId,
  admitCardScan,
  readOnly = false,
  onScanUploaded,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = admitCardScan ? `${MEDIA_BASE}/media/${admitCardScan}` : null;
  const previewIsPdf = admitCardScan?.toLowerCase().endsWith(".pdf");

  async function onFilePicked(file: File) {
    if (readOnly) return;
    setError(null);
    setUploading(true);
    try {
      if (!examId) {
        setError("Save this admission first.");
        return;
      }
      const updated = await uploadAdmissionAdmitCardScan(examId, file);
      onScanUploaded?.(updated.admit_card_scan ?? "");
    } catch {
      setError("Upload failed. Use a JPEG, PNG, WebP, or PDF under 10 MB.");
    } finally {
      setUploading(false);
    }
  }

  const canUpload = !readOnly && Boolean(examId);

  return (
    <>
      <div
        style={{
          border: "1px solid var(--border)",
          borderRadius: 10,
          overflow: "hidden",
          background: "var(--surface)",
        }}
      >
        <div className="student-doc-scan-preview-row">
          <div className="student-doc-scan-preview-media">
            {previewUrl && previewIsPdf ? (
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: "0.9rem" }}>
                View PDF
              </a>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt="Admit card"
                style={{
                  maxWidth: "100%",
                  maxHeight: "50vh",
                  objectFit: "contain",
                  borderRadius: 6,
                }}
              />
            ) : (
              <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>No file uploaded</span>
            )}
          </div>
          {previewUrl && admitCardScan && (
            <StudentDocScanMediaActions
              mediaUrl={previewUrl}
              scanPath={admitCardScan}
              fileStem="admission-admit-card-scan"
              examId={examId}
              printTitle="Admit card scan"
              isPdf={Boolean(previewIsPdf)}
            />
          )}
        </div>

        <div
          style={{
            padding: "12px 16px",
            borderTop: "1px solid var(--border)",
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            alignItems: "center",
          }}
        >
          {!examId && (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              Save this admission first to upload the admit card.
            </p>
          )}
          {canUpload && (
            <StudentDocScanUploadControls uploading={uploading} onFilePicked={(f) => void onFilePicked(f)} />
          )}
        </div>
      </div>

      {error && (
        <p style={{ margin: "8px 0 0", fontSize: "0.85rem", color: "var(--danger)" }}>{error}</p>
      )}
    </>
  );
}