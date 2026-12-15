/**
 * Admit Card tab: signed admit card scan upload (student_exams).
 */
import { useState } from "react";
import { mediaBase } from "../api/apiBase";
import axios from "axios";
import { uploadAdmissionAdmitCardScan } from "../api/admissions";
import { admissionScanUploadErrorMessage } from "../utils/admissionScanUploadValidation";
import { useObjectUrl } from "../hooks/useObjectUrl";
import { StudentDocScanMediaActions } from "./StudentDocScanMediaActions";
import { StudentDocScanUploadControls } from "./StudentDocScanUploadControls";

const MEDIA_BASE = mediaBase();

type Props = {
  examId?: number;
  admitCardScan?: string | null;
  readOnly?: boolean;
  onScanUploaded?: (scanPath: string) => void;
  stagedFile?: File | null;
  onStagedFileChange?: (file: File | null) => void;
  /** Edit: hold pick until save when Admit Card Downloaded is checked but not persisted yet. */
  deferUploadUntilSave?: boolean;
};

export function AdmissionAdmitCardFormPanel({
  examId,
  admitCardScan,
  readOnly = false,
  onScanUploaded,
  stagedFile = null,
  onStagedFileChange,
  deferUploadUntilSave = false,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stagedBlobUrl = useObjectUrl(stagedFile);

  const serverPreviewUrl = admitCardScan ? `${MEDIA_BASE}/media/${admitCardScan}` : null;
  const previewUrl = serverPreviewUrl ?? stagedBlobUrl;
  const previewIsPdf =
    (admitCardScan?.toLowerCase().endsWith(".pdf") ?? false) ||
    stagedFile?.type === "application/pdf";

  const stagingEnabled =
    Boolean(onStagedFileChange) && (!examId || deferUploadUntilSave);

  async function onFilePicked(file: File) {
    if (readOnly) return;
    setError(null);
    if (stagingEnabled) {
      onStagedFileChange!(file);
      return;
    }
    if (!examId) return;
    setUploading(true);
    try {
      const updated = await uploadAdmissionAdmitCardScan(examId, file);
      onScanUploaded?.(updated.admit_card_scan ?? "");
    } catch (e) {
      const detail = axios.isAxiosError(e) ? e.response?.data?.detail : undefined;
      setError(admissionScanUploadErrorMessage(detail));
    } finally {
      setUploading(false);
    }
  }

  const canUpload = !readOnly && (Boolean(examId) || stagingEnabled);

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
          {serverPreviewUrl && admitCardScan && (
            <StudentDocScanMediaActions
              mediaUrl={serverPreviewUrl}
              scanPath={admitCardScan}
              fileStem="admission-admit-card-scan"
              examId={examId}
              printTitle="Admit card scan"
              isPdf={Boolean(admitCardScan?.toLowerCase().endsWith(".pdf"))}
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
          {stagingEnabled && (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              Take a photo or choose a file now; it uploads when you save this admission.
            </p>
          )}
          {canUpload && (
            <StudentDocScanUploadControls
              uploading={uploading}
              onValidationError={setError}
              onFilePicked={(f) => void onFilePicked(f)}
            />
          )}
        </div>
      </div>

      {error && (
        <p style={{ margin: "8px 0 0", fontSize: "0.85rem", color: "var(--danger)" }}>{error}</p>
      )}
    </>
  );
}