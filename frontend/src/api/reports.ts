import api from "./client";

export interface KutirTypeSlice {
  kutir_type: string;
  count: number;
  percent: number;
}

export interface KutirTypeBreakdown {
  total: number;
  slices: KutirTypeSlice[];
}

export interface KutirTypeReportParams {
  zone_id?: number;
  district_id?: number;
  cluster_id?: number;
}

export async function fetchKutirTypeBreakdown(
  params?: KutirTypeReportParams,
): Promise<KutirTypeBreakdown> {
  const { data } = await api.get<KutirTypeBreakdown>("/reports/kutir-types", { params });
  return data;
}

export interface DistrictStudentSlice {
  district_id: number;
  district_name: string;
  count: number;
  percent: number;
}

export interface StudentsByDistrictBreakdown {
  total: number;
  slices: DistrictStudentSlice[];
}

export async function fetchStudentsByDistrict(
  params?: KutirTypeReportParams,
): Promise<StudentsByDistrictBreakdown> {
  const { data } = await api.get<StudentsByDistrictBreakdown>("/reports/students-by-district", {
    params,
  });
  return data;
}

export interface GenderStudentSlice {
  gender: string;
  count: number;
  percent: number;
}

export interface StudentsByGenderBreakdown {
  total: number;
  slices: GenderStudentSlice[];
}

export async function fetchStudentsByGender(
  params?: KutirTypeReportParams,
): Promise<StudentsByGenderBreakdown> {
  const { data } = await api.get<StudentsByGenderBreakdown>("/reports/students-by-gender", {
    params,
  });
  return data;
}

export interface ZoneStudentSlice {
  zone_id: number;
  zone_name: string;
  count: number;
  percent: number;
}

export interface StudentsByZoneBreakdown {
  total: number;
  slices: ZoneStudentSlice[];
}

export async function fetchStudentsByZone(
  params?: KutirTypeReportParams,
): Promise<StudentsByZoneBreakdown> {
  const { data } = await api.get<StudentsByZoneBreakdown>("/reports/students-by-zone", {
    params,
  });
  return data;
}

export interface AdmissionDetailsDistrictRow {
  district_id: number;
  district_name: string;
  kutir_applied: number;
  kutir_appeared: number;
  non_kutir_applied: number;
  non_kutir_appeared: number;
  total_applied: number;
  total_appeared: number;
  pct_appeared: number | null;
  kutir_boys_applied?: number | null;
  kutir_boys_appeared?: number | null;
  kutir_girls_applied?: number | null;
  kutir_girls_appeared?: number | null;
  non_kutir_boys_applied?: number | null;
  non_kutir_boys_appeared?: number | null;
  non_kutir_girls_applied?: number | null;
  non_kutir_girls_appeared?: number | null;
  total_boys_applied?: number | null;
  total_boys_appeared?: number | null;
  total_girls_applied?: number | null;
  total_girls_appeared?: number | null;
}

export interface AdmissionDetailsReport {
  school_start_year: number;
  by_gender: boolean;
  rows: AdmissionDetailsDistrictRow[];
}

export interface AdmissionDetailsParams {
  school_start_year: number;
  zone_id?: number;
  district_id?: number;
  cluster_id?: number;
  exam_type_id?: number;
  by_gender?: boolean;
}

export async function fetchAdmissionDetails(
  params: AdmissionDetailsParams,
): Promise<AdmissionDetailsReport> {
  const { data } = await api.get<AdmissionDetailsReport>("/reports/admission-details", {
    params,
  });
  return data;
}