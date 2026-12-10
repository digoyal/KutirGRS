import api from "./client";
import type { VisitPhotoLocation } from "../utils/visitPhotoGeolocation";

export interface KutirVisit {
  id: number;
  kutir_id: number;
  visited_by_id: number | null;
  /** Populated by API for display (no GET /users/{id} required). */
  visited_by_name?: string | null;
  visited_by_role?: string | null;
  visit_date: string;
  avg_attendance_morning: number | null;
  avg_attendance_evening: number | null;
  follow_timetable: boolean;
  kutir_closed: boolean;
  plan_hindi: boolean;
  plan_math: boolean;
  plan_english: boolean;
  timetable_plan_reason: string | null;
  math_topics_pre: string | null;
  math_topics_upper: string | null;
  english_topics_pre: string | null;
  english_topics_upper: string | null;
  timeslot_reason: string | null;
  grs_prep_remarks: string | null;
  physical_vs_registered: "Matched" | "Not Matched";
  workbook_percentage: number;
  workbook_completion: "Upto Date" | "Partial Upto Date" | "Not Uptodate";
  book_availability: "Sufficient" | "Lacking" | "More than required";
  cleanliness: number;
  hindi_proficiency: number;
  english_proficiency: number;
  maths_proficiency: number;
  evs_proficiency: number;
  reasoning_proficiency: number;
  material_management: number;
  kutir_performance: number;
  staff_behavior: number;
  reg_admission_forms: boolean;
  reg_attendance_students: boolean;
  reg_daily_activity: boolean;
  reg_observation: boolean;
  reg_students_data: boolean;
  reg_attendance_teachers: boolean;
  reg_students_documents: boolean;
  regular_students_morning: number | null;
  regular_students_evening: number | null;
  timeslot_bal_sabha: boolean;
  timeslot_sports: boolean;
  timeslot_yoga: boolean;
  timeslot_value_ed: boolean;
  timeslot_gk_map: boolean;
  visit_photo: string | null;
  visit_photo_latitude: number | null;
  visit_photo_longitude: number | null;
  visit_photo_accuracy_m: number | null;
  visit_photo_distance_from_kutir_m: number | null;
  final_remarks: string | null;
  created_at: string;
  updated_at: string;
}

export type KutirVisitCreate = Omit<
  KutirVisit,
  | "id"
  | "visited_by_id"
  | "visit_photo"
  | "visit_photo_latitude"
  | "visit_photo_longitude"
  | "visit_photo_accuracy_m"
  | "visit_photo_distance_from_kutir_m"
  | "created_at"
  | "updated_at"
>;

export const BLANK_VISIT: KutirVisitCreate = {
  kutir_id: 0,
  visit_date: new Date().toISOString().slice(0, 10),
  avg_attendance_morning: null,
  avg_attendance_evening: null,
  follow_timetable: false,
  kutir_closed: false,
  plan_hindi: false,
  plan_math: false,
  plan_english: false,
  timetable_plan_reason: null,
  math_topics_pre: null,
  math_topics_upper: null,
  english_topics_pre: null,
  english_topics_upper: null,
  timeslot_reason: null,
  grs_prep_remarks: null,
  physical_vs_registered: "Matched",
  workbook_percentage: 0,
  workbook_completion: "Upto Date",
  book_availability: "Sufficient",
  cleanliness: 3,
  hindi_proficiency: 3,
  english_proficiency: 3,
  maths_proficiency: 3,
  evs_proficiency: 3,
  reasoning_proficiency: 3,
  material_management: 3,
  kutir_performance: 3,
  staff_behavior: 3,
  reg_admission_forms: false,
  reg_attendance_students: false,
  reg_daily_activity: false,
  reg_observation: false,
  reg_students_data: false,
  reg_attendance_teachers: false,
  reg_students_documents: false,
  regular_students_morning: null,
  regular_students_evening: null,
  timeslot_bal_sabha: false,
  timeslot_sports: false,
  timeslot_yoga: false,
  timeslot_value_ed: false,
  timeslot_gk_map: false,
  final_remarks: null,
};

export interface VisitsListParams {
  kutir_id?: number;
  visited_by_id?: number;
  limit?: number;
  offset?: number;
}

export interface VisitsPage {
  items: KutirVisit[];
  total: number;
}

export async function listVisits(params: VisitsListParams = {}): Promise<KutirVisit[]> {
  const { data } = await api.get("/kutir-visits", { params });
  return data;
}

export async function listVisitsPaged(params: VisitsListParams = {}): Promise<VisitsPage> {
  const { data, headers } = await api.get("/kutir-visits", { params });
  return { items: data, total: parseInt(headers["x-total-count"] ?? "0", 10) };
}

export async function getVisit(id: number): Promise<KutirVisit> {
  const { data } = await api.get(`/kutir-visits/${id}`);
  return data;
}

export async function createVisit(payload: KutirVisitCreate): Promise<KutirVisit> {
  const { data } = await api.post("/kutir-visits", payload);
  return data;
}

export async function updateVisit(id: number, payload: Partial<KutirVisitCreate>): Promise<KutirVisit> {
  const { data } = await api.patch(`/kutir-visits/${id}`, payload);
  return data;
}

export async function deleteVisit(id: number): Promise<void> {
  await api.delete(`/kutir-visits/${id}`);
}

export async function uploadVisitPhoto(
  id: number,
  file: File,
  location: VisitPhotoLocation,
): Promise<KutirVisit> {
  const form = new FormData();
  form.append("file", file);
  form.append("visit_photo_latitude", String(location.latitude));
  form.append("visit_photo_longitude", String(location.longitude));
  if (location.accuracyM != null && Number.isFinite(location.accuracyM)) {
    form.append("visit_photo_accuracy_m", String(location.accuracyM));
  }
  const { data } = await api.post(`/kutir-visits/${id}/photo`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export type TopKutirsGeoLevel = "zone" | "district" | "cluster";

export interface TopKutirRow {
  kutir_id: number;
  kutir_name: string;
  district_name: string | null;
  cluster_name: string | null;
  num_visits: number;
  avg_performance: number;
}

export interface TopKutirsReport {
  title: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
  geo_path: string[];
  date_from: string;
  date_to: string;
  show_district: boolean;
  show_cluster: boolean;
  rows: TopKutirRow[];
}

export type KutirsRank = "top" | "bottom";

export async function fetchTopKutirsReport(params: {
  date_from: string;
  date_to: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
  rank?: KutirsRank;
}): Promise<TopKutirsReport> {
  const { data } = await api.get("/kutir-visits/top-kutirs", {
    params: { rank: "top", ...params },
  });
  return data;
}

export interface KutirPerformanceRow {
  kutir_id: number;
  kutir_name: string;
  district_name: string | null;
  cluster_name: string | null;
  num_visits: number;
  avg_score: number;
}

export interface KutirPerformanceReport {
  title: string;
  metric: string;
  metric_label: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
  geo_path: string[];
  date_from: string;
  date_to: string;
  show_district: boolean;
  show_cluster: boolean;
  rows: KutirPerformanceRow[];
}

export async function fetchKutirPerformanceReport(params: {
  date_from: string;
  date_to: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
  metric: string;
}): Promise<KutirPerformanceReport> {
  const { data } = await api.get("/kutir-visits/kutir-performance", { params });
  return data;
}

export interface VisitDetailedRow {
  visitor_name: string;
  visitor_role: string | null;
  state_name: string | null;
  zone_name: string | null;
  district_name: string | null;
  area_name: string | null;
  cluster_name: string | null;
  kutir_id: number;
  kutir_name: string;
  visit: KutirVisit;
}

export interface VisitDetailedReport {
  title: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
  geo_path: string[];
  date_from: string;
  date_to: string;
  rows: VisitDetailedRow[];
}

export async function fetchVisitDetailedReport(params: {
  date_from: string;
  date_to: string;
  level: TopKutirsGeoLevel;
  geo_id: number;
}): Promise<VisitDetailedReport> {
  const { data } = await api.get("/kutir-visits/detailed-report", { params });
  return data;
}
