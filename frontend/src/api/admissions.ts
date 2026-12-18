import api from "./client";

// ── School (minimal) ─────────────────────────────────────────────────────────
export interface SchoolMin {
  id: number;
  name: string;
  school_type: string;
  city: string | null;
  state: string;
}

// ── StudentExam ──────────────────────────────────────────────────────────────
export interface ExamScore {
  id: number;
  subject_id: number;
  subject?: { id: number; name: string };
  score: number | null;
}

export interface StudentExam {
  id: number;
  student_id: number;
  school_id: number | null;
  school_type: string | null;
  exam_type_id: number | null;
  school_start_year: number;
  eligible: boolean;
  applied: boolean;
  admit_card: boolean;
  appeared: boolean;
  result_declared: boolean;
  selected: boolean;
  admitted: boolean;
  admitted_school_id: number | null;
  no_admit_reason_id: number | null;
  exam_category_id: number | null;
  application_number: string | null;
  exam_center_id: number | null;
  roll_number: string | null;
  no_exam_reason_id: number | null;
  scores: ExamScore[];
  school?: SchoolMin;
  student?: { id: number; dob: string | null };
  admission_class: number | null;
  application_form_scan?: string | null;
  admit_card_scan?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentExamCreate {
  student_id: number;
  school_id?: number | null;
  school_type?: string | null;
  exam_type_id?: number | null;
  school_start_year: number;
  eligible?: boolean;
  applied?: boolean;
  admit_card?: boolean;
  appeared?: boolean;
  result_declared?: boolean;
  selected?: boolean;
  admitted?: boolean;
  admitted_school_id?: number | null;
  no_admit_reason_id?: number | null;
  exam_category_id?: number | null;
  application_number?: string | null;
  exam_center_id?: number | null;
  roll_number?: string | null;
  no_exam_reason_id?: number | null;
  scores?: { subject_id: number; score: number | null }[];
  admission_class?: number | null;  // 5 or 8
}

// ── StudentProgress ──────────────────────────────────────────────────────────
export type ProgressStatus =
  | "enrolled"
  | "promoted"
  | "transferred_to_local"
  | "dropped_out"
  | "graduated"
  | "admitted_to_college";

export type ProgressTrack = "six_twelve" | "nine_twelve";

export interface StudentProgress {
  id: number;
  student_id: number;
  school_id: number;
  school_type?: string | null;
  district_id?: number | null;
  academic_year: number;
  class_in_year: number | null;
  track: ProgressTrack;
  status: ProgressStatus;
  marks_6: number | null;
  marks_7: number | null;
  marks_8: number | null;
  marks_9: number | null;
  marks_10: number | null;
  marks_11: number | null;
  marks_12: number | null;
  enabled_mark_classes: number[];
  remarks: string | null;
  school?: SchoolMin;
  created_at: string;
  updated_at: string;
}

export interface StudentProgressCreate {
  student_id: number;
  school_id: number;
  academic_year: number;
  class_in_year?: number | null;
  track?: ProgressTrack;
  status?: ProgressStatus;
  marks_6?: number | null;
  marks_7?: number | null;
  marks_8?: number | null;
  marks_9?: number | null;
  marks_10?: number | null;
  marks_11?: number | null;
  marks_12?: number | null;
  remarks?: string | null;
}

// ── Admission funnel aggregates (home dashboard) ─────────────────────────────
export interface AdmissionFunnel {
  school_start_year: number;
  registered?: number;
  total: number;
  eligible: number;
  applied: number;
  admit_card: number;
  appeared: number;
  result_declared: number;
  selected: number;
  admitted: number;
}

export async function getAdmissionFunnel(params: {
  school_start_year: number;
  kutir_id?: number;
  cluster_id?: number;
  area_id?: number;
  district_id?: number;
  zone_id?: number;
  exam_type_id?: number;
}): Promise<AdmissionFunnel> {
  const { data } = await api.get("/student-exams/funnel", { params });
  return data;
}

export type AdmissionFunnelKutirRow = AdmissionFunnel & {
  kutir_id: number;
  kutir_name: string;
};

export async function getAdmissionFunnelByKutir(params: {
  school_start_year: number;
  kutir_id?: number;
  cluster_id?: number;
  area_id?: number;
  district_id?: number;
  zone_id?: number;
  exam_type_id?: number;
}): Promise<AdmissionFunnelKutirRow[]> {
  const { data } = await api.get("/student-exams/funnel-by-kutir", { params });
  return data;
}

export type AdmissionFunnelRowLevel = "zone" | "district" | "area" | "cluster" | "kutir";

export type AdmissionFunnelEntityRow = AdmissionFunnel & {
  entity_id: number;
  entity_name: string;
  row_level: AdmissionFunnelRowLevel;
  zone_name?: string | null;
  district_name?: string | null;
};

export type AdmissionFunnelEntityLevel = "zone" | "district" | "area" | "cluster" | "kutir";

export async function getAdmissionFunnelByEntity(params: {
  school_start_year: number;
  entity_level: AdmissionFunnelEntityLevel;
  admission_class?: number;
  exam_type_id?: number;
  kutir_id?: number;
  cluster_id?: number;
  area_id?: number;
  district_id?: number;
  zone_id?: number;
}): Promise<AdmissionFunnelEntityRow[]> {
  const { data } = await api.get("/student-exams/funnel-by-entity", { params });
  return data;
}

// ── API calls ────────────────────────────────────────────────────────────────
export async function listExams(params: {
  student_id?: number;
  school_id?: number;
  school_start_year?: number;
  admitted?: boolean;
  limit?: number;
  offset?: number;
} = {}): Promise<StudentExam[]> {
  const { data } = await api.get("/student-exams", { params });
  return data;
}

export async function getExam(id: number): Promise<StudentExam> {
  const { data } = await api.get(`/student-exams/${id}`);
  return data;
}

export async function createExam(payload: StudentExamCreate): Promise<StudentExam> {
  const { data } = await api.post("/student-exams", payload);
  return data;
}

export async function updateExam(id: number, payload: Partial<StudentExamCreate>): Promise<StudentExam> {
  const { data } = await api.patch(`/student-exams/${id}`, payload);
  return data;
}

export async function deleteExam(id: number): Promise<void> {
  await api.delete(`/student-exams/${id}`);
}

export async function downloadAdmissionApplicationForm(examId: number): Promise<Blob> {
  const { data } = await api.get(`/student-exams/${examId}/application-form.pdf`, {
    responseType: "blob",
  });
  return data;
}

export async function uploadAdmissionApplicationScan(
  examId: number,
  file: File,
): Promise<StudentExam> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post(`/student-exams/${examId}/application-form-scan`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function downloadAdmissionAdmitCard(examId: number): Promise<Blob> {
  const { data } = await api.get(`/student-exams/${examId}/admit-card.pdf`, {
    responseType: "blob",
  });
  return data;
}

export async function uploadAdmissionAdmitCardScan(
  examId: number,
  file: File,
): Promise<StudentExam> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post(`/student-exams/${examId}/admit-card-scan`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function listProgress(params: {
  student_id?: number;
  school_id?: number;
  academic_year?: number;
  limit?: number;
  offset?: number;
} = {}): Promise<StudentProgress[]> {
  const { data } = await api.get("/student-progress", { params });
  return data;
}

export async function getProgress(id: number): Promise<StudentProgress> {
  const { data } = await api.get(`/student-progress/${id}`);
  return data;
}

export async function createProgress(payload: StudentProgressCreate): Promise<StudentProgress> {
  const { data } = await api.post("/student-progress", payload);
  return data;
}

export async function updateProgress(id: number, payload: Partial<StudentProgressCreate>): Promise<StudentProgress> {
  const { data } = await api.patch(`/student-progress/${id}`, payload);
  return data;
}

export interface SchoolTypeRef {
  id: number;
  name: string;
}

export interface ExamTypeMin {
  id: number;
  name: string;
  school_types: SchoolTypeRef[];
}

export async function listExamTypes(): Promise<ExamTypeMin[]> {
  const { data } = await api.get("/lookups/exam-types");
  return data;
}

export async function deleteProgress(id: number): Promise<void> {
  await api.delete(`/student-progress/${id}`);
}

export interface SubjectRef { id: number; name: string; }
export interface ExamTypeSubjectRow { id: number; name: string; subjects: SubjectRef[]; }

export async function listExamTypeSubjects(): Promise<ExamTypeSubjectRow[]> {
  const { data } = await api.get("/lookups/exam-type-subjects");
  return data;
}

// ── Paged list helpers ────────────────────────────────────────────────────────
export type PipelineStageFilter =
  | ""
  | "eligible"
  | "applied"
  | "admit_card"
  | "appeared"
  | "result_declared"
  | "selected"
  | "admitted";

export interface ExamsListParams {
  student_id?: number;
  school_id?: number;
  school_start_year?: number;
  kutir_id?: number;
  cluster_id?: number;
  district_id?: number;
  pipeline_stage?: Exclude<PipelineStageFilter, "">;
  search?: string;
  exam_type_id?: number;
  limit?: number;
  offset?: number;
}

export interface ExamsPage {
  items: StudentExam[];
  total: number;
}

export async function listExamsPaged(params: ExamsListParams = {}): Promise<ExamsPage> {
  const { data, headers } = await api.get("/student-exams", { params });
  return { items: data, total: parseInt(headers["x-total-count"] ?? "0", 10) };
}

export interface ProgressListParams {
  student_id?: number;
  school_id?: number;
  academic_year?: number;
  kutir_id?: number;
  cluster_id?: number;
  district_id?: number;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface ProgressPage {
  items: StudentProgress[];
  total: number;
}

export async function listProgressPaged(params: ProgressListParams = {}): Promise<ProgressPage> {
  const { data, headers } = await api.get("/student-progress", { params });
  return { items: data, total: parseInt(headers["x-total-count"] ?? "0", 10) };
}
