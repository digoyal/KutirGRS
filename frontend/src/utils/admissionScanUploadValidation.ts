/** Admission application / admit-card scan uploads — keep in sync with backend `media_upload.py`. */

export const ADMISSION_SCAN_MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);

export const ADMISSION_SCAN_TYPE_ERROR = "Use a JPEG, PNG, WebP, or PDF.";
export const ADMISSION_SCAN_SIZE_ERROR = "File must be under 10 MB.";

export const ADMISSION_SCAN_UPLOAD_AFTER_SAVE_ERR =
  "Admission saved, but document upload failed. Use a JPEG, PNG, WebP, or PDF under 10 MB. You can upload again from this admission.";

const CONTENT_TYPE_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export function resolveAdmissionScanExtension(file: File): string | null {
  const name = file.name ?? "";
  const dot = name.lastIndexOf(".");
  let ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  if (ext === ".jpe") ext = ".jpeg";
  if (ALLOWED_EXT.has(ext)) return ext;
  const ct = (file.type ?? "").split(";")[0].trim().toLowerCase();
  const mapped = CONTENT_TYPE_EXT[ct];
  if (mapped && ALLOWED_EXT.has(mapped)) return mapped;
  if (ct === "image/jpeg") return ".jpg";
  return null;
}

/** First validation error message, or null when the file may be uploaded. */
export function validateAdmissionScanFile(file: File): string | null {
  if (!resolveAdmissionScanExtension(file)) {
    return ADMISSION_SCAN_TYPE_ERROR;
  }
  if (file.size > ADMISSION_SCAN_MAX_BYTES) {
    return ADMISSION_SCAN_SIZE_ERROR;
  }
  return null;
}

export function admissionScanUploadErrorMessage(detail: unknown): string {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  return `${ADMISSION_SCAN_TYPE_ERROR} ${ADMISSION_SCAN_SIZE_ERROR}`;
}