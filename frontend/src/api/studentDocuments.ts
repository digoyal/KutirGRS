import api from "./client";

export const DOC_TYPES = [
  { key: "student_photo", label: "Student Photo" },
  { key: "parent_photo", label: "Parent Photo" },
  { key: "parent_affidavit", label: "Parent Affidavit" },
  { key: "samagra_cert", label: "Samagra Cert" },
  { key: "aadhar_card", label: "Aadhar Card" },
  { key: "father_aadhar_card", label: "Father Aadhar Card" },
  { key: "mother_aadhar_card", label: "Mother Aadhar Card" },
  { key: "ayushman_card", label: "Ayushman Card" },
  { key: "sambal_card", label: "Sambal Card" },
  { key: "bpl_card", label: "BPL Card" },
  { key: "caste_cert", label: "Caste Cert" },
  { key: "income_cert", label: "Income Cert" },
  { key: "domicile_certificate", label: "Domicile Certificate" },
  { key: "mptaas_profile", label: "MPTAAS Profile" },
  { key: "bank_passbook", label: "Bank Passbook" },
] as const;

export type StudentDocTypeDef = (typeof DOC_TYPES)[number];

export const PARENT_AFFIDAVIT_DOC_KEY = "parent_affidavit";

const LEGACY_PARENT_AFFIDAVIT = new Set(["parent_affidevit"]);

export function docTypesForSlot(canonicalKey: string): string[] {
  if (canonicalKey === PARENT_AFFIDAVIT_DOC_KEY) {
    return [PARENT_AFFIDAVIT_DOC_KEY, ...LEGACY_PARENT_AFFIDAVIT];
  }
  return [canonicalKey];
}

export interface DocMeta {
  doc_type: string;
  filename: string;
  storage_path: string;
  uploaded_at: string;
}

export function findStudentDocForSlot(docs: DocMeta[], canonicalKey: string): DocMeta | undefined {
  const allowed = new Set(docTypesForSlot(canonicalKey));
  return docs.find((d) => allowed.has(d.doc_type));
}

export function studentDocSlotHasFile(docs: DocMeta[], canonicalKey: string): boolean {
  return findStudentDocForSlot(docs, canonicalKey) != null;
}

export async function listDocuments(studentId: number): Promise<DocMeta[]> {
  const r = await api.get<DocMeta[]>(`/students/${studentId}/documents`);
  return r.data;
}

export async function uploadDocument(studentId: number, docType: string, file: File): Promise<void> {
  const fd = new FormData();
  fd.append("file", file);
  await api.post(`/students/${studentId}/documents/${docType}`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function deleteDocument(studentId: number, docType: string): Promise<void> {
  await api.delete(`/students/${studentId}/documents/${encodeURIComponent(docType)}`);
}