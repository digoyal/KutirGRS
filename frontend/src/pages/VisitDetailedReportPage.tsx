import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ReportPageShell, ReportTable, RowCountBadge, type ReportCol } from "@parivaar/ui";
import {
  listZones,
  listDistricts,
  listAreas,
  listClusters,
  type Zone,
  type District,
  type Area,
  type Cluster,
} from "../api/geo";
import {
  fetchVisitDetailedReport,
  type KutirVisit,
  type TopKutirsGeoLevel,
  type VisitDetailedRow,
} from "../api/visits";
import { visitField } from "../constants/visitsFields";
import { ReportPageHeader } from "../components/ReportPageHeader";
import { countActiveFilters } from "../utils/geoFilters";

const today = () => new Date().toISOString().slice(0, 10);
const yearStart = () => `${new Date().getFullYear()}-01-01`;

type FilterId = number | "";

const defaultControlStyle: React.CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "8px 10px",
  fontSize: "16px",
  fontWeight: 400,
  minWidth: 0,
  width: "100%",
  background: "var(--bg-input)",
  color: "var(--text-primary)",
  boxSizing: "border-box",
};

const dateStyle: React.CSSProperties = {
  ...defaultControlStyle,
  padding: "8px 1.35rem 8px 10px",
};

const geoFieldStyle: React.CSSProperties = {
  flex: "1 1 110px",
  maxWidth: 150,
  minWidth: 100,
};

const dateFieldStyle: React.CSSProperties = {
  flex: "0 0 138px",
  maxWidth: 146,
  minWidth: 132,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 4,
};

const VISIT_DETAIL_KEYS: { key: keyof KutirVisit; label: string }[] = [
  { key: "visit_date", label: visitField("visit_date").label },
  { key: "avg_attendance_morning", label: "Attendance Morning" },
  { key: "avg_attendance_evening", label: "Attendance Evening" },
  { key: "regular_students_morning", label: "Regular Students Morning" },
  { key: "regular_students_evening", label: "Regular Students Evening" },
  { key: "follow_timetable", label: visitField("follow_timetable").label },
  { key: "kutir_closed", label: "Kutir Closed" },
  { key: "plan_hindi", label: "Plan Hindi" },
  { key: "plan_math", label: "Plan Math" },
  { key: "plan_english", label: "Plan English" },
  { key: "timetable_plan_reason", label: "Timetable / Plan Reason" },
  { key: "math_topics_pre", label: "Math Topics (Pre)" },
  { key: "math_topics_upper", label: "Math Topics (Upper)" },
  { key: "english_topics_pre", label: "English Topics (Pre)" },
  { key: "english_topics_upper", label: "English Topics (Upper)" },
  { key: "timeslot_reason", label: "Timeslot Reason" },
  { key: "physical_vs_registered", label: visitField("physical_vs_registered").label },
  { key: "workbook_percentage", label: visitField("workbook_percentage").label },
  { key: "workbook_completion", label: visitField("workbook_completion").label },
  { key: "book_availability", label: visitField("book_availability").label },
  { key: "cleanliness", label: visitField("cleanliness").label },
  { key: "hindi_proficiency", label: visitField("hindi_proficiency").label },
  { key: "english_proficiency", label: visitField("english_proficiency").label },
  { key: "maths_proficiency", label: visitField("maths_proficiency").label },
  { key: "evs_proficiency", label: visitField("evs_proficiency").label },
  { key: "reasoning_proficiency", label: visitField("reasoning_proficiency").label },
  { key: "material_management", label: visitField("material_management").label },
  { key: "kutir_performance", label: visitField("kutir_performance").label },
  { key: "staff_behavior", label: visitField("staff_behavior").label },
  { key: "reg_admission_forms", label: "Admission Forms" },
  { key: "reg_attendance_students", label: "Students Attendance Reg." },
  { key: "reg_daily_activity", label: "Daily Activity Reg." },
  { key: "reg_observation", label: "Observation Reg." },
  { key: "reg_students_data", label: "Student Alive Data" },
  { key: "reg_attendance_teachers", label: "Teachers Attendance Reg." },
  { key: "reg_students_documents", label: "Student Documents" },
  { key: "timeslot_bal_sabha", label: "Bal Sabha" },
  { key: "timeslot_sports", label: "Sports" },
  { key: "timeslot_yoga", label: "Yoga" },
  { key: "timeslot_value_ed", label: "Value Education" },
  { key: "timeslot_gk_map", label: "GK / Map" },
  { key: "grs_prep_remarks", label: visitField("grs_prep_remarks").label },
  { key: "final_remarks", label: visitField("final_remarks").label },
];

function fmtVisitCell(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

function buildVisitDetailColumns(): ReportCol<VisitDetailedRow>[] {
  const headerCols: ReportCol<VisitDetailedRow>[] = [
    {
      key: "visitor_name",
      label: "Visitor",
      sortable: true,
      sortValue: (r) => r.visitor_name,
      csvValue: (r) => r.visitor_name,
    },
    {
      key: "visitor_role",
      label: "Role",
      sortable: true,
      sortValue: (r) => r.visitor_role ?? "",
      csvValue: (r) => r.visitor_role ?? "",
    },
    {
      key: "state_name",
      label: "State",
      sortable: true,
      sortValue: (r) => r.state_name ?? "",
      csvValue: (r) => r.state_name ?? "",
    },
    {
      key: "zone_name",
      label: "Zone",
      sortable: true,
      sortValue: (r) => r.zone_name ?? "",
      csvValue: (r) => r.zone_name ?? "",
    },
    {
      key: "district_name",
      label: "District",
      sortable: true,
      sortValue: (r) => r.district_name ?? "",
      csvValue: (r) => r.district_name ?? "",
    },
    {
      key: "area_name",
      label: "Area",
      sortable: true,
      sortValue: (r) => r.area_name ?? "",
      csvValue: (r) => r.area_name ?? "",
    },
    {
      key: "cluster_name",
      label: "Cluster",
      sortable: true,
      sortValue: (r) => r.cluster_name ?? "",
      csvValue: (r) => r.cluster_name ?? "",
    },
    {
      key: "kutir_name",
      label: "Kutir",
      sortable: true,
      sortValue: (r) => r.kutir_name,
      csvValue: (r) => r.kutir_name,
    },
  ];

  const detailCols: ReportCol<VisitDetailedRow>[] = VISIT_DETAIL_KEYS.map(({ key, label }) => ({
    key: `visit.${String(key)}`,
    label,
    sortable: true,
    sortValue: (r) => {
      const v = r.visit[key];
      if (typeof v === "boolean") return v ? 1 : 0;
      if (typeof v === "number") return v;
      return String(v ?? "");
    },
    render: (r) => {
      const text = fmtVisitCell(r.visit[key]);
      return text || "—";
    },
    csvValue: (r) => fmtVisitCell(r.visit[key]),
  }));

  return [...headerCols, ...detailCols];
}

const VISIT_DETAIL_PAGE_SIZE = 50;

export default function VisitDetailedReportPage() {
  const [dateFrom, setDateFrom] = useState(yearStart);
  const [dateTo, setDateTo] = useState(today);
  const [zoneId, setZoneId] = useState<FilterId>("");
  const [districtId, setDistrictId] = useState<FilterId>("");
  const [clusterId, setClusterId] = useState<FilterId>("");

  const columns = useMemo(() => buildVisitDetailColumns(), []);

  const { data: zones = [] } = useQuery<Zone[]>({ queryKey: ["zones"], queryFn: listZones });
  const { data: districts = [] } = useQuery<District[]>({
    queryKey: ["districts", { parivaar_presence: true }],
    queryFn: () => listDistricts(undefined, { parivaar_presence: true }),
  });
  const { data: areas = [] } = useQuery<Area[]>({ queryKey: ["areas"], queryFn: () => listAreas() });
  const { data: clusters = [] } = useQuery<Cluster[]>({
    queryKey: ["clusters"],
    queryFn: () => listClusters(),
  });

  const districtsInZone = useMemo(
    () => (zoneId === "" ? [] : districts.filter((d) => d.zone_id === zoneId)),
    [districts, zoneId],
  );

  const clustersInDistrict = useMemo(() => {
    if (districtId === "") return [];
    const areaIds = new Set(areas.filter((a) => a.district_id === districtId).map((a) => a.id));
    return clusters.filter((c) => areaIds.has(c.area_id));
  }, [areas, clusters, districtId]);

  const scopePick: { level: TopKutirsGeoLevel; geoId: number } | null =
    clusterId !== ""
      ? { level: "cluster", geoId: clusterId }
      : districtId !== ""
        ? { level: "district", geoId: districtId }
        : zoneId !== ""
          ? { level: "zone", geoId: zoneId }
          : null;

  const enabled = scopePick !== null && !!dateFrom && !!dateTo && dateTo >= dateFrom;

  const { data: report, isLoading, isFetching, error } = useQuery({
    queryKey: ["visit-detailed-report", dateFrom, dateTo, scopePick?.level, scopePick?.geoId],
    queryFn: () =>
      fetchVisitDetailedReport({
        date_from: dateFrom,
        date_to: dateTo,
        level: scopePick!.level,
        geo_id: scopePick!.geoId,
      }),
    enabled,
  });

  const rows = report?.rows ?? [];

  const exportFilename = report
    ? `kutir_visit_detailed_${report.level}_${report.geo_id}_${report.date_from}_${report.date_to}`
    : undefined;

  function onZoneChange(next: FilterId) {
    setZoneId(next);
    setDistrictId("");
    setClusterId("");
  }

  function onDistrictChange(next: FilterId) {
    setDistrictId(next);
    setClusterId("");
  }

  return (
    <ReportPageShell
      header={<ReportPageHeader title={report?.title ?? "Kutir Visit Detailed Report"} />}
      filters={
        <>
          <div style={geoFieldStyle}>
            <label style={labelStyle}>Zone</label>
            <select
              value={zoneId === "" ? "" : String(zoneId)}
              onChange={(e) => onZoneChange(e.target.value ? Number(e.target.value) : "")}
              style={defaultControlStyle}
            >
              <option value="">Select…</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div style={geoFieldStyle}>
            <label style={labelStyle}>District</label>
            <select
              value={districtId === "" ? "" : String(districtId)}
              onChange={(e) => onDistrictChange(e.target.value ? Number(e.target.value) : "")}
              style={defaultControlStyle}
              disabled={zoneId === ""}
            >
              <option value="">{zoneId === "" ? "Select zone first…" : "Select…"}</option>
              {districtsInZone.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div style={geoFieldStyle}>
            <label style={labelStyle}>Cluster</label>
            <select
              value={clusterId === "" ? "" : String(clusterId)}
              onChange={(e) => setClusterId(e.target.value ? Number(e.target.value) : "")}
              style={defaultControlStyle}
              disabled={districtId === ""}
            >
              <option value="">
                {districtId === "" ? "Select district first…" : "Select…"}
              </option>
              {clustersInDistrict.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div style={dateFieldStyle}>
            <label style={labelStyle}>From</label>
            <input
              type="date"
              className="top-kutirs-date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              style={dateStyle}
            />
          </div>
          <div style={dateFieldStyle}>
            <label style={labelStyle}>To</label>
            <input
              type="date"
              className="top-kutirs-date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              style={dateStyle}
            />
          </div>
        </>
      }
      activeFilterCount={countActiveFilters(zoneId, districtId, clusterId)}
      isLoading={enabled && (isLoading || isFetching)}
      error={enabled && error ? "Could not load report. Check filters and try again." : undefined}
      isEmpty={Boolean(enabled && report && !isLoading && rows.length === 0)}
      emptyMessage="No visits in this period for the selected geography."
      toolbar={
        enabled && report && rows.length > 0 ? (
          <div style={{ display: "flex", alignItems: "center", marginBottom: 12, gap: 10, flexWrap: "wrap" }}>
            <RowCountBadge count={rows.length} />
            <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              {dateFrom} → {dateTo}
            </span>
          </div>
        ) : undefined
      }
    >
      {!enabled ? (
        <p style={{ color: "var(--text-secondary)" }}>
          Choose a time period and at least a zone (optionally district / cluster) to see kutir visit
          details.
        </p>
      ) : report && rows.length > 0 ? (
        <ReportTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.visit.id}
          pageSize={VISIT_DETAIL_PAGE_SIZE}
          exportFilename={exportFilename}
          printTitle={report.title}
          exportSubtitle={`${dateFrom} → ${dateTo}`}
        />
      ) : null}
    </ReportPageShell>
  );
}