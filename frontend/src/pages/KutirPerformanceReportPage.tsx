import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
  fetchKutirPerformanceReport,
  type TopKutirsGeoLevel,
  type KutirPerformanceReport,
} from "../api/visits";
import {
  KUTIR_PERFORMANCE_METRIC_KEYS,
  type KutirPerformanceMetricKey,
  visitFieldLabel,
} from "../constants/visitsFields";
import { ReportPageHeader } from "../components/ReportPageHeader";
import { countActiveFilters } from "../utils/geoFilters";

const today = () => new Date().toISOString().slice(0, 10);
const yearStart = () => `${new Date().getFullYear()}-01-01`;

type FilterId = number | "";
type PerformanceRow = KutirPerformanceReport["rows"][number];

const defaultControlStyle: React.CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 5,
  padding: "5px 8px",
  fontSize: "13px",
  fontWeight: 400,
  minWidth: 0,
  width: "100%",
  background: "var(--bg-input)",
  color: "var(--text-primary)",
  boxSizing: "border-box",
  lineHeight: 1.25,
};

const dateStyle: React.CSSProperties = {
  ...defaultControlStyle,
  padding: "5px 1.2rem 5px 8px",
};

/** Primary report control — matches table amber accent. */
const metricSelectStyle: React.CSSProperties = {
  border: "1.5px solid var(--badge-amber-fg)",
  borderRadius: 5,
  padding: "5px 8px",
  fontSize: "13px",
  fontWeight: 700,
  minWidth: 0,
  width: "100%",
  background: "var(--badge-amber-bg)",
  color: "var(--badge-amber-fg)",
  boxSizing: "border-box",
  lineHeight: 1.25,
};

const geoFieldStyle: React.CSSProperties = {
  flex: "0 1 88px",
  maxWidth: 112,
  minWidth: 84,
};

const metricFieldStyle: React.CSSProperties = {
  flex: "1 1 148px",
  maxWidth: 192,
  minWidth: 132,
};

const dateFieldStyle: React.CSSProperties = {
  flex: "0 0 124px",
  maxWidth: 132,
  minWidth: 118,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.7rem",
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 2,
};

const metricLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.7rem",
  fontWeight: 700,
  color: "var(--badge-amber-fg)",
  marginBottom: 2,
};

const filterHintStyle: React.CSSProperties = {
  color: "var(--text-secondary)",
  fontSize: "13px",
  lineHeight: 1.35,
  margin: 0,
};

const districtColWidth = { width: "5.5rem", minWidth: "5rem", maxWidth: "6.5rem" };
const centerNumStyle = { textAlign: "center" as const, fontVariantNumeric: "tabular-nums" as const };
const districtTdStyle: React.CSSProperties = {
  color: "var(--text-secondary)",
  fontSize: "0.82rem",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function stars(n: number) {
  const full = Math.round(n);
  return "★".repeat(full) + "☆".repeat(5 - full);
}

function avgColumnLabel(report: KutirPerformanceReport): string {
  return `Avg ${visitFieldLabel(report.metric)}`;
}

function buildReportColumns(report: KutirPerformanceReport): ReportCol<PerformanceRow>[] {
  const avgLabel = avgColumnLabel(report);
  const cols: ReportCol<PerformanceRow>[] = [];
  if (report.show_district) {
    cols.push({
      key: "district",
      label: "District",
      sortable: true,
      sortValue: (r) => r.district_name ?? "",
      render: (r) => r.district_name ?? "—",
      tdStyle: districtTdStyle,
      ...districtColWidth,
    });
  }
  if (report.show_cluster) {
    cols.push({
      key: "cluster",
      label: "Cluster",
      sortable: true,
      sortValue: (r) => r.cluster_name ?? "",
      render: (r) => r.cluster_name ?? "—",
      tdStyle: districtTdStyle,
      ...districtColWidth,
    });
  }
  cols.push(
    {
      key: "kutir_name",
      label: "Kutir Name",
      sortable: true,
      sortValue: (r) => r.kutir_name,
      render: (r) => (
        <Link
          to={`/kutirs/${r.kutir_id}`}
          style={{
            color: "var(--badge-amber-fg)",
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          {r.kutir_name}
        </Link>
      ),
      csvValue: (r) => r.kutir_name,
    },
    {
      key: "num_visits",
      label: "Num Visits",
      sortable: true,
      sortValue: (r) => r.num_visits,
      render: (r) => r.num_visits,
      tdStyle: centerNumStyle,
    },
    {
      key: "avg_score",
      label: avgLabel,
      sortable: true,
      sortValue: (r) => r.avg_score,
      render: (r) => (
        <>
          <span style={{ color: "var(--star-active)" }}>{stars(r.avg_score)}</span>
          <span
            style={{
              fontSize: "0.78rem",
              color: "var(--text-secondary)",
              marginLeft: 6,
            }}
          >
            {r.avg_score.toFixed(2)}
          </span>
        </>
      ),
      csvValue: (r) => r.avg_score.toFixed(2),
    },
  );
  return cols;
}

export default function KutirPerformanceReportPage() {
  const [dateFrom, setDateFrom] = useState(yearStart);
  const [dateTo, setDateTo] = useState(today);
  const [level, setLevel] = useState<TopKutirsGeoLevel>("district");
  const [metric, setMetric] = useState<KutirPerformanceMetricKey>("kutir_performance");
  const [zoneId, setZoneId] = useState<FilterId>("");
  const [districtId, setDistrictId] = useState<FilterId>("");
  const [clusterId, setClusterId] = useState<FilterId>("");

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

  const districtsInZone = useMemo(
    () => (zoneId === "" ? [] : districts.filter((d) => d.zone_id === zoneId)),
    [districts, zoneId],
  );

  const clustersInDistrict = useMemo(() => {
    if (districtId === "") return [];
    const areaIds = new Set(areas.filter((a) => a.district_id === districtId).map((a) => a.id));
    return clusters.filter((c) => areaIds.has(c.area_id));
  }, [areas, clusters, districtId]);

  const geoId: FilterId =
    level === "zone" ? zoneId : level === "district" ? districtId : clusterId;

  const enabled = geoId !== "" && !!dateFrom && !!dateTo && dateTo >= dateFrom;

  const { data: report, isLoading, isFetching, error } = useQuery({
    queryKey: ["kutir-performance", dateFrom, dateTo, level, geoId, metric],
    queryFn: () =>
      fetchKutirPerformanceReport({
        date_from: dateFrom,
        date_to: dateTo,
        level,
        geo_id: Number(geoId),
        metric,
      }),
    enabled,
  });

  const tableColumns = useMemo(
    () => (report ? buildReportColumns(report) : []),
    [report],
  );

  const exportFilename = useMemo(() => {
    if (!report) return undefined;
    return `kutir_performance_${report.metric}_${report.level}_${report.geo_id}_${report.date_from}_${report.date_to}`;
  }, [report]);

  const exportSubtitle = report ? `${report.date_from} → ${report.date_to}` : undefined;

  function onLevelChange(next: TopKutirsGeoLevel) {
    setLevel(next);
    setZoneId("");
    setDistrictId("");
    setClusterId("");
  }

  function onZoneChange(next: FilterId) {
    setZoneId(next);
    setDistrictId("");
    setClusterId("");
  }

  function onDistrictChange(next: FilterId) {
    setDistrictId(next);
    setClusterId("");
  }

  const showZone = true;
  const showDistrict = level === "district" || level === "cluster";
  const showCluster = level === "cluster";

  const promptLevel =
    level === "zone" ? "zone" : level === "district" ? "zone and district" : "zone, district, and cluster";

  return (
    <ReportPageShell
      style={{ padding: "18px 22px" }}
      header={<ReportPageHeader title={report?.title ?? "Kutir Performance"} />}
      filters={
        <>
        <div style={metricFieldStyle}>
          <label style={metricLabelStyle}>Attribute</label>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as KutirPerformanceMetricKey)}
            style={metricSelectStyle}
          >
            {KUTIR_PERFORMANCE_METRIC_KEYS.map((key) => (
              <option key={key} value={key}>
                {visitFieldLabel(key)}
              </option>
            ))}
          </select>
        </div>
        <div style={geoFieldStyle}>
          <label style={labelStyle}>Geo level</label>
          <select
            value={level}
            onChange={(e) => onLevelChange(e.target.value as TopKutirsGeoLevel)}
            style={defaultControlStyle}
          >
            <option value="zone">Zone</option>
            <option value="district">District</option>
            <option value="cluster">Cluster</option>
          </select>
        </div>
        {showZone && (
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
        )}
        {showDistrict && (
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
        )}
        {showCluster && (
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
        )}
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
      activeFilterCount={countActiveFilters(
        zoneId,
        showDistrict ? districtId : "",
        showCluster ? clusterId : "",
      )}
      isLoading={enabled && (isLoading || isFetching)}
      error={enabled && error ? "Could not load report. Check filters and try again." : undefined}
      isEmpty={Boolean(enabled && report && !isLoading && report.rows.length === 0)}
      emptyMessage="No visits in this period for the selected geography."
      toolbar={
        enabled && report && !isLoading && report.rows.length > 0 ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              marginBottom: 12,
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <RowCountBadge count={report.rows.length} />
            <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              {dateFrom} → {dateTo}
            </span>
          </div>
        ) : undefined
      }
    >
      {!enabled ? (
        <p style={filterHintStyle}>
          Choose an attribute, time period, and {promptLevel} to see all kutirs ranked by average
          score.
        </p>
      ) : report && !isLoading && report.rows.length > 0 ? (
        <ReportTable
          columns={tableColumns}
          data={report.rows}
          rowKey={(r) => r.kutir_id}
          exportFilename={exportFilename}
          printTitle={report.title}
          exportSubtitle={exportSubtitle}
        />
      ) : null}
    </ReportPageShell>
  );
}