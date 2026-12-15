/**
 * Bottom-of-form documents: exactly two tabs — Application (Applied+) and Admit Card (admit_card+).
 */
import React, { useEffect, useState } from "react";
import { viewStyles } from "@parivaar/ui";
import { STAGES } from "./admissions-pipeline";
import { AdmissionApplicationFormPanel } from "./AdmissionApplicationFormPanel";
import { AdmissionAdmitCardFormPanel } from "./AdmissionAdmitCardFormPanel";

export type AdmissionDocTab = "application" | "admission_card";

const sec: React.CSSProperties = viewStyles.section;

const APPLIED_LABEL = STAGES.find((s) => s.key === "applied")!.label;
const ADMIT_CARD_LABEL = STAGES.find((s) => s.key === "admit_card")!.label;

type Props = {
  applied: boolean;
  admitCard: boolean;
  examId?: number;
  applicationFormScan?: string | null;
  admitCardScan?: string | null;
  readOnly?: boolean;
  onApplicationScanUploaded?: (scanPath: string) => void;
  onAdmitCardScanUploaded?: (scanPath: string) => void;
  stagedApplicationFile?: File | null;
  onStagedApplicationFileChange?: (file: File | null) => void;
  stagedAdmitCardFile?: File | null;
  onStagedAdmitCardFileChange?: (file: File | null) => void;
  deferApplicationScanUpload?: boolean;
  deferAdmitCardScanUpload?: boolean;
};

function resolveTab(
  applied: boolean,
  admitCard: boolean,
  preferred: AdmissionDocTab,
): AdmissionDocTab {
  if (preferred === "application" && applied) return "application";
  if (preferred === "admission_card" && admitCard) return "admission_card";
  if (applied) return "application";
  if (admitCard) return "admission_card";
  return preferred;
}

export function AdmissionDocumentTabs({
  applied,
  admitCard,
  examId,
  applicationFormScan,
  admitCardScan,
  readOnly = false,
  onApplicationScanUploaded,
  onAdmitCardScanUploaded,
  stagedApplicationFile,
  onStagedApplicationFileChange,
  stagedAdmitCardFile,
  onStagedAdmitCardFileChange,
  deferApplicationScanUpload = false,
  deferAdmitCardScanUpload = false,
}: Props) {
  const [tab, setTab] = useState<AdmissionDocTab>("application");

  const appliedEnabled = applied === true;
  const admitCardEnabled = admitCard === true;

  useEffect(() => {
    setTab((cur) => resolveTab(appliedEnabled, admitCardEnabled, cur));
  }, [appliedEnabled, admitCardEnabled]);

  const tabs: {
    key: AdmissionDocTab;
    label: string;
    enabled: boolean;
    unlockHint: string;
  }[] = [
    {
      key: "application",
      label: "Application",
      enabled: appliedEnabled,
      unlockHint: `Check ${APPLIED_LABEL} in Pipeline Stage`,
    },
    {
      key: "admission_card",
      label: "Admit Card",
      enabled: admitCardEnabled,
      unlockHint: `Check ${ADMIT_CARD_LABEL} in Pipeline Stage`,
    },
  ];

  const active = resolveTab(appliedEnabled, admitCardEnabled, tab);
  const activeMeta = tabs.find((t) => t.key === active)!;

  return (
    <section style={sec}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 0,
          marginBottom: 12,
          borderBottom: "1px solid var(--border)",
        }}
        role="tablist"
        aria-label="Admission documents"
      >
        {tabs.map((t) => {
          const isActive = active === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-disabled={!t.enabled}
              disabled={!t.enabled}
              title={!t.enabled ? t.unlockHint : undefined}
              onClick={() => {
                if (t.enabled) setTab(t.key);
              }}
              style={{
                background: "transparent",
                border: "none",
                cursor: t.enabled ? "pointer" : "not-allowed",
                padding: "10px 16px",
                minHeight: 40,
                fontSize: "max(16px, 0.875rem)",
                display: "flex",
                gap: 6,
                alignItems: "center",
                fontWeight: isActive ? 700 : 400,
                color: isActive
                  ? "var(--badge-blue-fg)"
                  : t.enabled
                    ? "var(--text-secondary)"
                    : "var(--text-secondary)",
                opacity: t.enabled ? 1 : 0.5,
                borderBottom: isActive
                  ? "2px solid var(--badge-blue-fg)"
                  : "2px solid transparent",
                flex: "1 1 auto",
                justifyContent: "center",
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={activeMeta.label}>
        {!activeMeta.enabled ? (
          <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
            {activeMeta.unlockHint}.
          </p>
        ) : active === "application" ? (
          <AdmissionApplicationFormPanel
            examId={examId}
            applicationFormScan={applicationFormScan}
            readOnly={readOnly}
            onScanUploaded={onApplicationScanUploaded}
            stagedFile={stagedApplicationFile}
            onStagedFileChange={onStagedApplicationFileChange}
            deferUploadUntilSave={deferApplicationScanUpload}
          />
        ) : (
          <AdmissionAdmitCardFormPanel
            examId={examId}
            admitCardScan={admitCardScan}
            readOnly={readOnly}
            onScanUploaded={onAdmitCardScanUploaded}
            stagedFile={stagedAdmitCardFile}
            onStagedFileChange={onStagedAdmitCardFileChange}
            deferUploadUntilSave={deferAdmitCardScanUpload}
          />
        )}
      </div>
    </section>
  );
}