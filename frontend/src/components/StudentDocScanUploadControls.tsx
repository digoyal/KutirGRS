/**
 * Camera + gallery upload for admission document scans (images or PDF).
 * Same pattern as VisitForm photo controls; PDF allowed on gallery picker only.
 */
import { useRef } from "react";
import { grs } from "../styles/grs";
import { validateAdmissionScanFile } from "../utils/admissionScanUploadValidation";

type Props = {
  uploading?: boolean;
  disabled?: boolean;
  onFilePicked: (file: File) => void;
  onValidationError?: (message: string) => void;
};

export function StudentDocScanUploadControls({
  uploading = false,
  disabled = false,
  onFilePicked,
  onValidationError,
}: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  function clearInputs() {
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  }

  function handleChange(file: File | undefined) {
    if (!file || disabled || uploading) return;
    const validationError = validateAdmissionScanFile(file);
    if (validationError) {
      onValidationError?.(validationError);
      clearInputs();
      return;
    }
    onFilePicked(file);
    clearInputs();
  }

  const busy = uploading || disabled;

  return (
    <div className="student-doc-upload">
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="student-doc-input-hidden"
        aria-hidden
        tabIndex={-1}
        disabled={busy}
        onChange={(e) => handleChange(e.target.files?.[0])}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*,application/pdf"
        className="student-doc-input-hidden"
        aria-hidden
        tabIndex={-1}
        disabled={busy}
        onChange={(e) => handleChange(e.target.files?.[0])}
      />
      <button
        type="button"
        style={grs.btnPrimary}
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
      >
        {uploading ? "Uploading…" : "Take photo"}
      </button>
      <button
        type="button"
        style={grs.btnSecondary}
        disabled={busy}
        onClick={() => galleryRef.current?.click()}
      >
        Upload file
      </button>
    </div>
  );
}