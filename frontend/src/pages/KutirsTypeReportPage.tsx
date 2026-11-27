import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ReportPageShell } from "@parivaar/ui";
import { listZones, listDistricts, type Zone, type District } from "../api/geo";
import {
  fetchKutirTypeBreakdown,
  fetchStudentsByDistrict,
  fetchStudentsByGender,
  fetchStudentsByZone,
} from "../api/reports";
import KutirTypePieChart from "../components/KutirTypePieChart";
import StudentsByDistrictBarChart from "../components/StudentsByDistrictBarChart";
import StudentsByGenderPieChart from "../components/StudentsByGenderPieChart";
import StudentsByZonePieChart from "../components/StudentsByZonePieChart";
import { ReportPageHeader } from "../components/ReportPageHeader";
import { countActiveFilters } from "../utils/geoFilters";

type FilterId = number | "";

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 4,
};

const controlStyle: React.CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 6,
  padding: "8px 10px",
  fontSize: "16px",
  minWidth: 0,
  width: "100%",
  background: "var(--bg-input)",
  color: "var(--text-primary)",
  boxSizing: "border-box",
};

const fieldStyle: React.CSSProperties = {
  flex: "1 1 0",
  minWidth: 0,
  maxWidth: "none",
};

export default function KutirsTypeReportPage() {
  const [zoneId, setZoneId] = useState<FilterId>("");
  const [districtId, setDistrictId] = useState<FilterId>("");

  const { data: zones = [] } = useQuery({ queryKey: ["zones"], queryFn: listZones });
  const { data: districts = [] } = useQuery({
    queryKey: ["districts", zoneId],
    queryFn: () => listDistricts(zoneId === "" ? undefined : Number(zoneId)),
    enabled: zoneId !== "",
  });

  const params = useMemo(() => {
    if (districtId !== "") return { district_id: Number(districtId) };
    if (zoneId !== "") return { zone_id: Number(zoneId) };
    return {};
  }, [zoneId, districtId]);

  const activeFilterCount = countActiveFilters(zoneId, districtId);

  const {
    data: kutirData,
    isLoading: kutirLoading,
    error: kutirError,
  } = useQuery({
    queryKey: ["kutir-type-breakdown", params],
    queryFn: () => fetchKutirTypeBreakdown(params),
  });

  const {
    data: studentsDistrictData,
    isLoading: studentsDistrictLoading,
    error: studentsDistrictError,
  } = useQuery({
    queryKey: ["students-by-district", params],
    queryFn: () => fetchStudentsByDistrict(params),
  });

  const {
    data: studentsGenderData,
    isLoading: studentsGenderLoading,
    error: studentsGenderError,
  } = useQuery({
    queryKey: ["students-by-gender", params],
    queryFn: () => fetchStudentsByGender(params),
  });

  const {
    data: studentsZoneData,
    isLoading: studentsZoneLoading,
    error: studentsZoneError,
  } = useQuery({
    queryKey: ["students-by-zone", params],
    queryFn: () => fetchStudentsByZone(params),
  });

  const isLoading =
    kutirLoading || studentsDistrictLoading || studentsGenderLoading || studentsZoneLoading;
  const error =
    kutirError ?? studentsDistrictError ?? studentsGenderError ?? studentsZoneError;

  function onZoneChange(next: FilterId) {
    setZoneId(next);
    setDistrictId("");
  }

  const filters = (
    <>
      <div className="kutirs-type-report-filter-field" style={fieldStyle}>
        <label style={labelStyle} htmlFor="kutirs-type-zone">
          Zone
        </label>
        <select
          id="kutirs-type-zone"
          style={controlStyle}
          value={zoneId === "" ? "" : String(zoneId)}
          onChange={(e) => onZoneChange(e.target.value === "" ? "" : Number(e.target.value))}
        >
          <option value="">All zones</option>
          {zones.map((z: Zone) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </select>
      </div>
      <div className="kutirs-type-report-filter-field" style={fieldStyle}>
        <label style={labelStyle} htmlFor="kutirs-type-district">
          District
        </label>
        <select
          id="kutirs-type-district"
          style={controlStyle}
          value={districtId === "" ? "" : String(districtId)}
          disabled={zoneId === ""}
          onChange={(e) => setDistrictId(e.target.value === "" ? "" : Number(e.target.value))}
        >
          <option value="">All districts</option>
          {districts.map((d: District) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
    </>
  );

  const errMsg = error instanceof Error ? error.message : error ? String(error) : null;

  return (
    <ReportPageShell
      className="kutirs-type-report-page"
      header={<ReportPageHeader title="Summary" />}
      filters={filters}
      activeFilterCount={activeFilterCount}
      isLoading={isLoading}
      error={errMsg}
    >
      {(kutirData || studentsGenderData || studentsZoneData || studentsDistrictData) && (
        <div
          style={{
            padding: "16px 12px",
            border: "1px solid var(--border)",
            borderRadius: 8,
            background: "var(--bg-card)",
            minWidth: 0,
            overflow: "visible",
          }}
        >
          <div
            className="summary-report-charts"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
              alignItems: "stretch",
              minWidth: 0,
            }}
          >
            <div className="summary-report-pies">
              {kutirData && (
                <KutirTypePieChart slices={kutirData.slices} total={kutirData.total} />
              )}
              {studentsGenderData && (
                <StudentsByGenderPieChart
                  slices={studentsGenderData.slices}
                  total={studentsGenderData.total}
                />
              )}
              {studentsZoneData && (
                <StudentsByZonePieChart
                  slices={studentsZoneData.slices}
                  total={studentsZoneData.total}
                />
              )}
            </div>
            {studentsDistrictData && (
              <StudentsByDistrictBarChart
                slices={studentsDistrictData.slices}
                total={studentsDistrictData.total}
              />
            )}
          </div>
        </div>
      )}
    </ReportPageShell>
  );
}