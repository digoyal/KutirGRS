import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ReportPageShell, ReportTable, RowCountBadge, type ReportCol } from "@parivaar/ui";
import api from "../api/client";
import {
  getAdmissionFunnelByEntity,
  listExamTypes,
  listExams,
  type AdmissionFunnelEntityLevel,
  type AdmissionFunnelEntityRow,
  type AdmissionFunnelRowLevel,
  type StudentExam,
} from "../api/admissions";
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
import { listKutirs, type Kutir as KutirListItem } from "../api/kutirs";
import { STAGES, FUNNEL_STAGE_LABELS } from "../components/admissions-pipeline";
import { ReportPageHeader } from "../components/ReportPageHeader";
import { countActiveFilters, type FilterId } from "../utils/geoFilters";
import { studentLabel } from "../utils/studentLabel";

const CURRENT_YEAR = new Date().getFullYear();

/** Report table columns: Registered (distinct students) then pipeline stages. */
const REPORT_FUNNEL_COLUMNS = [
  { key: "registered" as const, label: "Registered" },
  ...STAGES.map((s) => ({ key: s.key, label: FUNNEL_STAGE_LABELS[s.key] })),
] as const;

type ReportFunnelKey = (typeof REPORT_FUNNEL_COLUMNS)[number]["key"];
type ReportStageCounts = Record<ReportFunnelKey, number>;

interface Kutir { id: number; name: string; code: string }
interface Student { id: number; first_name: string; last_name: string; kutir_id: number | null }
interface School { id: number; name: string; school_type: string }

function useKutirs() {
  return useQuery<Kutir[]>({ queryKey: ["kutirs"], queryFn: async () => (await api.get("/kutirs", { params: { limit: 500 } })).data });
}
function useStudents() {
  return useQuery<Student[]>({ queryKey: ["students-all"], queryFn: async () => (await api.get("/students", { params: { limit: 5000 } })).data });
}
function useSchools() {
  return useQuery<School[]>({ queryKey: ["schools"], queryFn: async () => (await api.get("/schools", { params: { limit: 500 } })).data });
}

type FunnelRow = {
  entity: { id: number; name: string; level: AdmissionFunnelRowLevel };
  zone_name?: string | null;
  district_name?: string | null;
} & ReportStageCounts;

const FUNNEL_ROW_COLUMN: Record<AdmissionFunnelRowLevel, string> = {
  zone: "Zone",
  district: "District",
  area: "Area",
  cluster: "Cluster",
  kutir: "Kutir",
};

function emptyReportCounts(): ReportStageCounts {
  return Object.fromEntries(REPORT_FUNNEL_COLUMNS.map((s) => [s.key, 0])) as ReportStageCounts;
}

function funnelRowsToTotals(rows: FunnelRow[]): ReportStageCounts {
  return rows.reduce(
    (acc, r) => {
      for (const col of REPORT_FUNNEL_COLUMNS) acc[col.key] += r[col.key];
      return acc;
    },
    emptyReportCounts(),
  );
}

function entityFunnelToRows(rows: AdmissionFunnelEntityRow[]): FunnelRow[] {
  return rows.map((r) => {
    const counts = emptyReportCounts();
    counts.registered = r.registered ?? 0;
    for (const stage of STAGES) {
      counts[stage.key] = r[stage.key];
    }
    return {
      entity: { id: r.entity_id, name: r.entity_name, level: r.row_level },
      zone_name: r.zone_name,
      district_name: r.district_name,
      ...counts,
    };
  });
}

const funnelNumStyle: React.CSSProperties = {
  textAlign: "center",
  fontVariantNumeric: "tabular-nums",
};

function funnelConvLabel(r: FunnelRow): string {
  return r.registered > 0 ? `${Math.round((r.admitted / r.registered) * 100)}%` : "—";
}

function FunnelReportTable({
  rows,
  totals,
  columnLabel,
  year,
  includeZoneColumn,
  includeDistrictColumn,
  zoneNameForEntityId,
  districtNameForEntityId,
}: {
  rows: FunnelRow[];
  totals: ReportStageCounts;
  columnLabel: string;
  year: number;
  /** When entity level is District or Area, show Zone before the entity column. */
  includeZoneColumn?: boolean;
  /** When entity level is Area, show District between Zone and Area. */
  includeDistrictColumn?: boolean;
  zoneNameForEntityId?: (entityId: number) => string;
  districtNameForEntityId?: (entityId: number) => string;
}) {
  const columns = useMemo((): ReportCol<FunnelRow>[] => {
    const stageCols: ReportCol<FunnelRow>[] = REPORT_FUNNEL_COLUMNS.map((s) => ({
      key: s.key,
      label: s.label,
      sortable: true,
      sortValue: (r) => r[s.key],
      render: (r) => {
        const v = r[s.key];
        const highlight = (s.key === "selected" || s.key === "admitted") && v > 0;
        return (
          <span
            style={{
              color: highlight ? "var(--status-success-fg)" : undefined,
              fontWeight: highlight ? 700 : 400,
            }}
          >
            {v}
          </span>
        );
      },
      csvValue: (r) => String(r[s.key]),
      tdStyle: funnelNumStyle,
    }));
    const zoneCol: ReportCol<FunnelRow> = {
      key: "zone",
      label: "Zone",
      sortable: true,
      sortValue: (r) => r.zone_name ?? zoneNameForEntityId?.(r.entity.id) ?? "",
      render: (r) => (
        <span style={{ color: "var(--text-primary)" }}>
          {r.zone_name ?? zoneNameForEntityId?.(r.entity.id) ?? "—"}
        </span>
      ),
      csvValue: (r) => r.zone_name ?? zoneNameForEntityId?.(r.entity.id) ?? "—",
      tdStyle: { textAlign: "left" },
    };
    const districtCol: ReportCol<FunnelRow> = {
      key: "district",
      label: "District",
      sortable: true,
      sortValue: (r) => r.district_name ?? districtNameForEntityId?.(r.entity.id) ?? "",
      render: (r) => (
        <span style={{ color: "var(--text-primary)" }}>
          {r.district_name ?? districtNameForEntityId?.(r.entity.id) ?? "—"}
        </span>
      ),
      csvValue: (r) => r.district_name ?? districtNameForEntityId?.(r.entity.id) ?? "—",
      tdStyle: { textAlign: "left" },
    };
    const entityCol: ReportCol<FunnelRow> = {
      key: "entity",
      label: columnLabel,
      sortable: true,
      sortValue: (r) => r.entity.name,
      render: (r) =>
        r.entity.level === "kutir" ? (
          <Link
            to={`/kutirs/${r.entity.id}`}
            style={{ color: "var(--badge-blue-fg)", textDecoration: "none", fontWeight: 600 }}
          >
            {r.entity.name}
          </Link>
        ) : (
          <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{r.entity.name}</span>
        ),
      csvValue: (r) => r.entity.name,
      tdStyle: { textAlign: "left" },
    };
    return [
      ...(includeZoneColumn ? [zoneCol] : []),
      ...(includeDistrictColumn ? [districtCol] : []),
      entityCol,
      ...stageCols,
      {
        key: "conv",
        label: "Conv. %",
        sortable: true,
        sortValue: (r) => (r.registered > 0 ? (r.admitted / r.registered) * 100 : -1),
        render: (r) => funnelConvLabel(r),
        csvValue: (r) => funnelConvLabel(r),
        tdStyle: funnelNumStyle,
      },
    ];
  }, [columnLabel, includeZoneColumn, includeDistrictColumn, zoneNameForEntityId, districtNameForEntityId]);

  const exportFooterRow = useMemo(() => {
    const conv =
      totals.registered > 0 ? `${Math.round((totals.admitted / totals.registered) * 100)}%` : "—";
    return [
      ...(includeZoneColumn ? ["—"] : []),
      ...(includeDistrictColumn ? ["—"] : []),
      "Total",
      ...REPORT_FUNNEL_COLUMNS.map((s) => String(totals[s.key])),
      conv,
    ];
  }, [totals, includeZoneColumn, includeDistrictColumn]);

  const footer = (
    <tr>
      {includeZoneColumn ? (
        <td style={{ textAlign: "left", fontWeight: 700 }}>—</td>
      ) : null}
      {includeDistrictColumn ? (
        <td style={{ textAlign: "left", fontWeight: 700 }}>—</td>
      ) : null}
      <td style={{ textAlign: "left", fontWeight: 700 }}>Total</td>
      {REPORT_FUNNEL_COLUMNS.map((s) => (
        <td key={s.key} style={{ ...funnelNumStyle, fontWeight: 700 }}>
          {totals[s.key]}
        </td>
      ))}
      <td style={{ ...funnelNumStyle, fontWeight: 700 }}>{exportFooterRow[exportFooterRow.length - 1]}</td>
    </tr>
  );

  const exportSubtitle = `School year ${year}-${String(year + 1).slice(2)}`;

  return (
    <ReportTable
      columns={columns}
      data={rows}
      rowKey={(r) => `${r.entity.level}-${r.entity.id}`}
      footer={footer}
      exportFilename={`admission-funnel-${year}-${String(year + 1).slice(2)}`}
      printTitle="Admission Funnel"
      exportSubtitle={exportSubtitle}
      exportFooterRow={exportFooterRow}
    />
  );
}

type FunnelEntityLevel = AdmissionFunnelEntityLevel;

const funnelControlStyle: React.CSSProperties = {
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

const funnelLevelSelectStyle: React.CSSProperties = {
  border: "1.5px solid var(--badge-blue-fg)",
  borderRadius: 6,
  padding: "6px 8px",
  fontSize: "14px",
  fontWeight: 700,
  minWidth: 0,
  width: "100%",
  background: "var(--badge-blue-bg)",
  color: "var(--badge-blue-fg)",
  boxSizing: "border-box",
};

const funnelGeoFieldStyle: React.CSSProperties = {
  flex: "1 1 110px",
  maxWidth: 150,
  minWidth: 100,
};

const funnelLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 4,
};

const funnelGeoLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.78rem",
  fontWeight: 700,
  color: "var(--badge-blue-fg)",
  marginBottom: 4,
};

function useAdmittedRows(year: number) {
  const { data: kutirs = [] } = useKutirs();
  const { data: students = [] } = useStudents();
  const { data: schools = [] } = useSchools();
  const { data: exams = [], isLoading, error } = useQuery<StudentExam[]>({
    queryKey: ["exams-admitted-report", year],
    queryFn: () => listExams({ school_start_year: year, admitted: true }),
  });

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const kutirMap = new Map(kutirs.map((k) => [k.id, k]));
  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  const admitted = exams
    .filter((e) => e.admitted && e.admitted_school_id)
    .sort((a, b) => {
      const kA = studentMap.get(a.student_id)?.kutir_id ?? 0;
      const kB = studentMap.get(b.student_id)?.kutir_id ?? 0;
      return kA - kB;
    });

  return { admitted, studentMap, kutirMap, schoolMap, isLoading, error };
}

function AdmittedReportTable({
  admitted,
  studentMap,
  kutirMap,
  schoolMap,
  year,
}: {
  admitted: StudentExam[];
  studentMap: Map<number, Student>;
  kutirMap: Map<number, Kutir>;
  schoolMap: Map<number, School>;
  year: number;
}) {
  const columns = useMemo((): ReportCol<StudentExam>[] => {
    const secondaryCell: React.CSSProperties = {
      fontSize: "0.82rem",
      color: "var(--text-secondary)",
    };
    return [
      {
        key: "student",
        label: "Student",
        sortable: true,
        sortValue: (e) => {
          const s = studentMap.get(e.student_id);
          return studentLabel(s, String(e.student_id));
        },
        render: (e) => {
          const s = studentMap.get(e.student_id);
          return (
            <Link
              to={`/students/${e.student_id}`}
              style={{ color: "var(--status-success-fg)", textDecoration: "none", fontWeight: 600 }}
            >
              {studentLabel(s, `#${e.student_id}`)}
            </Link>
          );
        },
        csvValue: (e) => {
          const s = studentMap.get(e.student_id);
          return studentLabel(s, String(e.student_id));
        },
      },
      {
        key: "kutir",
        label: "Kutir",
        sortable: true,
        sortValue: (e) => {
          const s = studentMap.get(e.student_id);
          const kutir = kutirMap.get(s?.kutir_id ?? 0);
          return kutir?.name ?? "";
        },
        render: (e) => {
          const s = studentMap.get(e.student_id);
          const kutir = kutirMap.get(s?.kutir_id ?? 0);
          return kutir ? (
            <Link
              to={`/kutirs/${kutir.id}`}
              style={{ color: "var(--badge-blue-fg)", textDecoration: "none" }}
            >
              {kutir.name}
            </Link>
          ) : (
            "—"
          );
        },
        csvValue: (e) => {
          const s = studentMap.get(e.student_id);
          const kutir = kutirMap.get(s?.kutir_id ?? 0);
          return kutir?.name ?? "";
        },
        tdStyle: secondaryCell,
      },
      {
        key: "school",
        label: "Admitted School",
        sortable: true,
        sortValue: (e) => schoolMap.get(e.admitted_school_id!)?.name ?? "",
        render: (e) => {
          const school = schoolMap.get(e.admitted_school_id!);
          return (
            <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
              {school?.name ?? `#${e.admitted_school_id}`}
            </span>
          );
        },
        csvValue: (e) => schoolMap.get(e.admitted_school_id!)?.name ?? "",
      },
      {
        key: "school_type",
        label: "Type",
        sortable: true,
        sortValue: (e) => schoolMap.get(e.admitted_school_id!)?.school_type ?? "",
        render: (e) => {
          const school = schoolMap.get(e.admitted_school_id!);
          return school ? (
            <span
              style={{
                background: "var(--badge-blue-bg)",
                color: "var(--badge-blue-fg)",
                borderRadius: 4,
                padding: "2px 7px",
                fontSize: "0.75rem",
                fontWeight: 600,
              }}
            >
              {school.school_type}
            </span>
          ) : null;
        },
        csvValue: (e) => schoolMap.get(e.admitted_school_id!)?.school_type ?? "",
      },
      {
        key: "application_number",
        label: "App #",
        sortable: true,
        sortValue: (e) => e.application_number ?? "",
        render: (e) => e.application_number ?? "—",
        csvValue: (e) => e.application_number ?? "",
        tdStyle: secondaryCell,
      },
      {
        key: "roll_number",
        label: "Roll #",
        sortable: true,
        sortValue: (e) => e.roll_number ?? "",
        render: (e) => e.roll_number ?? "—",
        csvValue: (e) => e.roll_number ?? "",
        tdStyle: secondaryCell,
      },
    ];
  }, [studentMap, kutirMap, schoolMap]);

  return (
    <ReportTable
      columns={columns}
      data={admitted}
      rowKey={(e) => e.id}
      exportFilename={`admitted_${year}`}
      printTitle="Admitted Students"
      exportSubtitle={`School year ${year}-${String(year + 1).slice(2)}`}
    />
  );
}

function SchoolYearSelect({ year, setYear }: { year: number; setYear: (y: number) => void }) {
  return (
    <div style={{ flex: "1 1 140px", maxWidth: 180, minWidth: 120 }}>
      <label
        style={{
          display: "block",
          fontSize: "0.78rem",
          fontWeight: 600,
          color: "var(--text-secondary)",
          marginBottom: 4,
        }}
      >
        School year
      </label>
      <select
        value={year}
        onChange={(e) => setYear(Number(e.target.value))}
        style={{
          border: "1px solid var(--border)",
          borderRadius: 6,
          padding: "8px 10px",
          fontSize: "16px",
          width: "100%",
          boxSizing: "border-box",
          background: "var(--bg-input)",
          color: "var(--text-primary)",
        }}
      >
        {[CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR].map((y) => (
          <option key={y} value={y}>
            {y}-{String(y + 1).slice(2)}
          </option>
        ))}
      </select>
    </div>
  );
}

type AdmissionClassFilter = "" | 5 | 8;

export function AdmissionFunnelReportPage() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [admissionClass, setAdmissionClass] = useState<AdmissionClassFilter>("");
  const [examTypeId, setExamTypeId] = useState<FilterId>("");
  const [level, setLevel] = useState<FunnelEntityLevel>("district");
  const [zoneId, setZoneId] = useState<FilterId>("");
  const [districtId, setDistrictId] = useState<FilterId>("");
  const [areaId, setAreaId] = useState<FilterId>("");
  const [clusterId, setClusterId] = useState<FilterId>("");
  const [kutirId, setKutirId] = useState<FilterId>("");

  const { data: zones = [] } = useQuery<Zone[]>({
    queryKey: ["zones"],
    queryFn: listZones,
  });
  const { data: districts = [] } = useQuery<District[]>({
    queryKey: ["districts", { parivaar_presence: true }],
    queryFn: () => listDistricts(undefined, { parivaar_presence: true }),
  });
  const { data: areas = [] } = useQuery<Area[]>({
    queryKey: ["areas"],
    queryFn: () => listAreas(),
  });
  const { data: clusters = [] } = useQuery<Cluster[]>({
    queryKey: ["clusters"],
    queryFn: () => listClusters(),
  });
  const { data: kutirs = [] } = useQuery<KutirListItem[]>({
    queryKey: ["kutirs-funnel", { limit: 500 }],
    queryFn: () => listKutirs({ limit: 500 }),
  });
  const { data: examTypes = [] } = useQuery({
    queryKey: ["exam-types"],
    queryFn: () => listExamTypes(),
  });

  const districtsInZone = useMemo(
    () => (zoneId === "" ? [] : districts.filter((d) => d.zone_id === zoneId)),
    [districts, zoneId],
  );
  const areasInDistrict = useMemo(
    () => (districtId === "" ? [] : areas.filter((a) => a.district_id === districtId)),
    [areas, districtId],
  );
  const clustersInArea = useMemo(
    () => (areaId === "" ? [] : clusters.filter((c) => c.area_id === areaId)),
    [clusters, areaId],
  );
  const kutirsInCluster = useMemo(
    () => (clusterId === "" ? [] : kutirs.filter((k) => k.cluster_id === clusterId)),
    [kutirs, clusterId],
  );

  const leafGeoId: FilterId = level === "kutir" ? kutirId : "";

  const enabled =
    level === "zone" ||
    level === "district" ||
    level === "area" ||
    level === "cluster" ||
    leafGeoId !== "";

  const funnelParams = useMemo(() => {
    const base = {
      school_start_year: year,
      entity_level: level,
      ...(admissionClass !== "" ? { admission_class: admissionClass } : {}),
      ...(examTypeId !== "" ? { exam_type_id: Number(examTypeId) } : {}),
    };
    if (level === "district") {
      return { ...base, ...(zoneId !== "" ? { zone_id: Number(zoneId) } : {}) };
    }
    if (level === "area") {
      return {
        ...base,
        ...(zoneId !== "" ? { zone_id: Number(zoneId) } : {}),
        ...(districtId !== "" ? { district_id: Number(districtId) } : {}),
      };
    }
    if (level === "cluster") {
      return {
        ...base,
        ...(zoneId !== "" ? { zone_id: Number(zoneId) } : {}),
        ...(districtId !== "" ? { district_id: Number(districtId) } : {}),
      };
    }
    if (level === "kutir" && kutirId !== "") return { ...base, kutir_id: Number(kutirId) };
    return base;
  }, [year, admissionClass, examTypeId, level, zoneId, districtId, kutirId]);

  const { data: funnelByEntity = [], isLoading, isFetching, error } = useQuery({
    queryKey: ["admission-funnel-report-by-entity", funnelParams],
    queryFn: () => getAdmissionFunnelByEntity(funnelParams),
    enabled,
  });

  const funnelRows = useMemo(() => entityFunnelToRows(funnelByEntity), [funnelByEntity]);
  const funnelTotals = useMemo(() => funnelRowsToTotals(funnelRows), [funnelRows]);
  const zoneNameById = useMemo(() => new Map(zones.map((z) => [z.id, z.name])), [zones]);
  const districtZoneNameById = useMemo(() => {
    const m = new Map<number, string>();
    for (const d of districts) {
      const zn = zoneNameById.get(d.zone_id);
      if (zn) m.set(d.id, zn);
    }
    return m;
  }, [districts, zoneNameById]);
  const districtNameById = useMemo(
    () => new Map(districts.map((d) => [d.id, d.name])),
    [districts],
  );
  const areaDistrictIdByAreaId = useMemo(
    () => new Map(areas.map((a) => [a.id, a.district_id])),
    [areas],
  );
  const clusterAreaIdByClusterId = useMemo(
    () => new Map(clusters.map((c) => [c.id, c.area_id])),
    [clusters],
  );
  const includeDistrictZoneColumn = level === "district" || level === "area" || level === "cluster";
  const includeAreaDistrictColumn = level === "area" || level === "cluster";
  const zoneNameForFunnelEntity = useMemo(() => {
    if (level === "district") {
      return (entityId: number) => districtZoneNameById.get(entityId) ?? "—";
    }
    if (level === "area") {
      return (areaId: number) => {
        const districtId = areaDistrictIdByAreaId.get(areaId);
        return districtId !== undefined ? (districtZoneNameById.get(districtId) ?? "—") : "—";
      };
    }
    if (level === "cluster") {
      return (clusterEntityId: number) => {
        const areaId = clusterAreaIdByClusterId.get(clusterEntityId);
        if (areaId === undefined) return "—";
        const districtId = areaDistrictIdByAreaId.get(areaId);
        return districtId !== undefined ? (districtZoneNameById.get(districtId) ?? "—") : "—";
      };
    }
    return undefined;
  }, [level, districtZoneNameById, areaDistrictIdByAreaId, clusterAreaIdByClusterId]);
  const districtNameForAreaEntity = useMemo(
    () => {
      if (level === "area") {
        return (areaId: number) => {
          const districtId = areaDistrictIdByAreaId.get(areaId);
          return districtId !== undefined ? (districtNameById.get(districtId) ?? "—") : "—";
        };
      }
      if (level === "cluster") {
        return (clusterEntityId: number) => {
          const areaId = clusterAreaIdByClusterId.get(clusterEntityId);
          if (areaId === undefined) return "—";
          const districtId = areaDistrictIdByAreaId.get(areaId);
          return districtId !== undefined ? (districtNameById.get(districtId) ?? "—") : "—";
        };
      }
      return undefined;
    },
    [level, areaDistrictIdByAreaId, districtNameById, clusterAreaIdByClusterId],
  );
  const funnelColumnLabel = funnelByEntity[0]?.row_level
    ? FUNNEL_ROW_COLUMN[funnelByEntity[0].row_level]
    : FUNNEL_ROW_COLUMN[
        level === "zone"
          ? "zone"
          : level === "district"
            ? "district"
            : level === "area"
              ? "area"
              : level === "cluster"
                ? "cluster"
                : "kutir"
      ];
  const funnelExamTotal = useMemo(
    () => funnelByEntity.reduce((sum, r) => sum + r.total, 0),
    [funnelByEntity],
  );

  function onLevelChange(next: FunnelEntityLevel) {
    setLevel(next);
    setZoneId("");
    setDistrictId("");
    setAreaId("");
    setClusterId("");
    setKutirId("");
  }

  function onZoneChange(next: FilterId) {
    setZoneId(next);
    setDistrictId("");
    setAreaId("");
    setClusterId("");
    setKutirId("");
  }

  function onDistrictChange(next: FilterId) {
    setDistrictId(next);
    setAreaId("");
    setClusterId("");
    setKutirId("");
  }

  function onAreaChange(next: FilterId) {
    setAreaId(next);
    setClusterId("");
    setKutirId("");
  }

  function onClusterChange(next: FilterId) {
    setClusterId(next);
    setKutirId("");
  }

  const showZone = level !== "zone";
  const showDistrict =
    level === "area" || level === "cluster"
      ? zoneId !== ""
      : level !== "zone" && level !== "district";
  const zoneAllOption = level === "district" || level === "area" || level === "cluster";
  const districtAllOption = level === "area" || level === "cluster";
  const showArea = level === "kutir";
  const showCluster = level === "kutir";
  const showKutir = level === "kutir";

  const promptParts: string[] = [];
  if (showZone) promptParts.push("zone");
  if (showDistrict) promptParts.push("district");
  if (showArea) promptParts.push("area");
  if (showCluster) promptParts.push("cluster");
  if (showKutir) promptParts.push("kutir");

  return (
    <ReportPageShell
      header={<ReportPageHeader title="Admission Funnel" />}
      filters={
        <>
          <div style={funnelGeoFieldStyle}>
            <label style={funnelGeoLabelStyle}>Entity level</label>
            <select
              value={level}
              onChange={(e) => onLevelChange(e.target.value as FunnelEntityLevel)}
              style={funnelLevelSelectStyle}
            >
              <option value="zone">Zone</option>
              <option value="district">District</option>
              <option value="area">Area</option>
              <option value="cluster">Cluster</option>
              <option value="kutir">Kutir</option>
            </select>
          </div>
          {showZone && (
            <div style={funnelGeoFieldStyle}>
              <label style={funnelLabelStyle}>Zone</label>
              <select
                value={zoneId === "" ? "" : String(zoneId)}
                onChange={(e) => onZoneChange(e.target.value ? Number(e.target.value) : "")}
                style={funnelControlStyle}
              >
                <option value="">{zoneAllOption ? "- All -" : "Select…"}</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showDistrict && (
            <div style={funnelGeoFieldStyle}>
              <label style={funnelLabelStyle}>District</label>
              <select
                value={districtId === "" ? "" : String(districtId)}
                onChange={(e) => onDistrictChange(e.target.value ? Number(e.target.value) : "")}
                style={funnelControlStyle}
                disabled={!districtAllOption && zoneId === ""}
              >
                <option value="">
                  {districtAllOption
                    ? "- All -"
                    : zoneId === ""
                      ? "Select zone first…"
                      : "Select…"}
                </option>
                {districtsInZone.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showArea && (
            <div style={funnelGeoFieldStyle}>
              <label style={funnelLabelStyle}>Area</label>
              <select
                value={areaId === "" ? "" : String(areaId)}
                onChange={(e) => onAreaChange(e.target.value ? Number(e.target.value) : "")}
                style={funnelControlStyle}
                disabled={districtId === ""}
              >
                <option value="">{districtId === "" ? "Select district first…" : "Select…"}</option>
                {areasInDistrict.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showCluster && (
            <div style={funnelGeoFieldStyle}>
              <label style={funnelLabelStyle}>Cluster</label>
              <select
                value={clusterId === "" ? "" : String(clusterId)}
                onChange={(e) => onClusterChange(e.target.value ? Number(e.target.value) : "")}
                style={funnelControlStyle}
                disabled={areaId === ""}
              >
                <option value="">{areaId === "" ? "Select area first…" : "Select…"}</option>
                {clustersInArea.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showKutir && (
            <div style={funnelGeoFieldStyle}>
              <label style={funnelLabelStyle}>Kutir</label>
              <select
                value={kutirId === "" ? "" : String(kutirId)}
                onChange={(e) => setKutirId(e.target.value ? Number(e.target.value) : "")}
                style={funnelControlStyle}
                disabled={clusterId === ""}
              >
                <option value="">{clusterId === "" ? "Select cluster first…" : "Select…"}</option>
                {kutirsInCluster.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div style={funnelGeoFieldStyle}>
            <label style={funnelLabelStyle}>Class</label>
            <select
              value={admissionClass === "" ? "" : String(admissionClass)}
              onChange={(e) => {
                const v = e.target.value;
                setAdmissionClass(v === "" ? "" : (Number(v) as 5 | 8));
              }}
              style={funnelControlStyle}
            >
              <option value="">All</option>
              <option value="5">5th</option>
              <option value="8">8th</option>
            </select>
          </div>
          <div style={funnelGeoFieldStyle}>
            <label style={funnelLabelStyle}>Exam type</label>
            <select
              value={examTypeId === "" ? "" : String(examTypeId)}
              onChange={(e) => {
                const v = e.target.value;
                setExamTypeId(v === "" ? "" : Number(v));
              }}
              aria-label="Exam type"
              style={funnelControlStyle}
            >
              <option value="">All</option>
              {examTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <SchoolYearSelect year={year} setYear={setYear} />
        </>
      }
      activeFilterCount={countActiveFilters(
        year !== CURRENT_YEAR ? year : "",
        admissionClass,
        examTypeId,
        showZone ? zoneId : "",
        showDistrict ? districtId : "",
        showArea ? areaId : "",
        showCluster ? clusterId : "",
        showKutir ? kutirId : "",
      )}
      isLoading={enabled && (isLoading || isFetching)}
      error={enabled && error ? "Could not load funnel. Check filters and try again." : undefined}
      isEmpty={Boolean(enabled && !isLoading && funnelRows.length === 0)}
      emptyMessage={`No exam records for ${year} in the selected geography.`}
      toolbar={
        enabled && funnelRows.length > 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <RowCountBadge count={funnelExamTotal} />
            <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              exam records · {year}
              {funnelTotals.registered > 0
                ? ` · ${Math.round((funnelTotals.admitted / funnelTotals.registered) * 100)}% registered→admitted`
                : ""}
            </span>
          </div>
        ) : undefined
      }
    >
      {!enabled ? (
        <p style={{ color: "var(--text-secondary)" }}>
          Choose entity level and {promptParts.join(", ")} to see the admission funnel for the school year.
        </p>
      ) : funnelRows.length > 0 ? (
        <FunnelReportTable
          rows={funnelRows}
          totals={funnelTotals}
          columnLabel={funnelColumnLabel}
          year={year}
          includeZoneColumn={includeDistrictZoneColumn}
          includeDistrictColumn={includeAreaDistrictColumn}
          zoneNameForEntityId={zoneNameForFunnelEntity}
          districtNameForEntityId={districtNameForAreaEntity}
        />
      ) : null}
    </ReportPageShell>
  );
}

export function AdmittedStudentsReportPage() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const { admitted, studentMap, kutirMap, schoolMap, isLoading, error } = useAdmittedRows(year);

  return (
    <ReportPageShell
      header={<ReportPageHeader title="Admitted Students" />}
      filters={<SchoolYearSelect year={year} setYear={setYear} />}
      activeFilterCount={countActiveFilters(year !== CURRENT_YEAR ? year : "")}
      isLoading={isLoading}
      error={error ? "Could not load report. Try again." : undefined}
      isEmpty={!isLoading && admitted.length === 0}
      emptyMessage={`No admitted students for ${year}.`}
      toolbar={
        admitted.length > 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <RowCountBadge count={admitted.length} />
            <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              admitted in {year}
            </span>
          </div>
        ) : undefined
      }
    >
      {admitted.length > 0 ? (
        <AdmittedReportTable
          admitted={admitted}
          studentMap={studentMap}
          kutirMap={kutirMap}
          schoolMap={schoolMap}
          year={year}
        />
      ) : null}
    </ReportPageShell>
  );
}
