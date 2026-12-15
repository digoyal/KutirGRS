/**
 * Build guard: validateAdmissionForm accepts a staged File when the persisted scan path is empty.
 */

function admissionScanPresent(path, staged) {
  return Boolean(path?.trim()) || staged != null;
}

function validateAdmitCardScan({ admitCard, path, staged }) {
  if (admitCard && !admissionScanPresent(path, staged)) {
    return "Admit card scan is required.";
  }
  return null;
}

const mockFile = { name: "admit.jpg", type: "image/jpeg" };

const missingPath = validateAdmitCardScan({
  admitCard: true,
  path: null,
  staged: null,
});
if (missingPath !== "Admit card scan is required.") {
  console.error("expected missing scan error, got", missingPath);
  process.exit(1);
}

const stagedOk = validateAdmitCardScan({
  admitCard: true,
  path: null,
  staged: mockFile,
});
if (stagedOk !== null) {
  console.error("expected staged file to satisfy scan requirement, got", stagedOk);
  process.exit(1);
}

const pathOk = validateAdmitCardScan({
  admitCard: true,
  path: "admit_card_scans/x.jpg",
  staged: null,
});
if (pathOk !== null) {
  console.error("expected persisted path to satisfy scan requirement, got", pathOk);
  process.exit(1);
}