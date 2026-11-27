import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ReportPageShell,
  ReportTable,
  RowCountBadge,
  type ReportCol,
  type ReportHeaderCell,
} from "@parivaar/ui";
import { listExamTypes } from "../api/admissions";
import { fetchAdmissionDetails, type AdmissionDetailsDistrictRow } from "../api/reports";
import { ReportPageHeader } from "../components/ReportPageHeader";
import { countActiveFilters, type FilterId } from "../utils/geoFilters";
import "./admission-details-report.css";

const CURRENT_YEAR = new Date().getFullYear();

/** Header + body tint classes for Applied/Appeared column pairs (see admission-details-report.css). */
const COL_GROUP_KUTIR = "admission-details-col-group-kutir";
const COL_GROUP_NON_KUTIR = "admission-details-col-group-non-kutir";
const COL_GROUP_TOTAL = "admission-details-col-group-total";

const numCellStyle = { textAlign: "center" as const };
const numericColWidth = { width: "3.25rem", minWidth: "3rem", maxWidth: "4rem" };
const pctColWidth = { width: "3.25rem", minWidth: "3rem", maxWidth: "3.5rem" };
const districtColWidth = { width: "5.5rem", minWidth: "5rem", maxWidth: "6rem" };
const compactNumericColWidth = { width: "2.75rem", minWidth: "2.5rem", maxWidth: "3.25rem" };

function pctLabel(pct: number | null): string {
  return pct === null ? "—" : `${pct}%`;
}

/** Same rounding as API `pct_appeared` (one decimal; null when applied is 0). */
function sidePctAppeared(applied: number, appeared: number): number | null {
  return applied > 0 ? Math.round((appeared / applied) * 1000) / 10 : null;
}

type GenderGroup = "kutir" | "non_kutir" | "total";

const GENDER_COLS_PER_GROUP = 6;

function groupAppliedTotalKey(group: GenderGroup): keyof AdmissionDetailsDistrictRow {
  if (group === "kutir") return "kutir_applied";
  if (group === "non_kutir") return "non_kutir_applied";
  return "total_applied";
}

function groupAppearedTotalKey(group: GenderGroup): keyof AdmissionDetailsDistrictRow {
  if (group === "kutir") return "kutir_appeared";
  if (group === "non_kutir") return "non_kutir_appeared";
  return "total_appeared";
}

type GenderLeafCol = {
  key: keyof AdmissionDetailsDistrictRow;
  sortKey: keyof AdmissionDetailsDistrictRow;
  headerLabel: string;
};

function genderLeafCols(group: GenderGroup): GenderLeafCol[] {
  return [
    {
      key: `${group}_boys_applied` as keyof AdmissionDetailsDistrictRow,
      sortKey: `${group}_boys_applied` as keyof AdmissionDetailsDistrictRow,
      headerLabel: "Boys",
    },
    {
      key: `${group}_girls_applied` as keyof AdmissionDetailsDistrictRow,
      sortKey: `${group}_girls_applied` as keyof AdmissionDetailsDistrictRow,
      headerLabel: "Girls",
    },
    {
      key: groupAppliedTotalKey(group),
      sortKey: groupAppliedTotalKey(group),
      headerLabel: "Total",
    },
    {
      key: `${group}_boys_appeared` as keyof AdmissionDetailsDistrictRow,
      sortKey: `${group}_boys_appeared` as keyof AdmissionDetailsDistrictRow,
      headerLabel: "Boys",
    },
    {
      key: `${group}_girls_appeared` as keyof AdmissionDetailsDistrictRow,
      sortKey: `${group}_girls_appeared` as keyof AdmissionDetailsDistrictRow,
      headerLabel: "Girls",
    },
    {
      key: groupAppearedTotalKey(group),
      sortKey: groupAppearedTotalKey(group),
      headerLabel: "Total",
    },
  ];
}

function buildGenderGroupCols(
  group: GenderGroup,
  groupClass: string,
): ReportCol<AdmissionDetailsDistrictRow>[] {
  return genderLeafCols(group).map(({ key, headerLabel }) => ({
    key: String(key),
    label: headerLabel,
    sortable: true,
    sortValue: (r: AdmissionDetailsDistrictRow) => {
      const v = r[key];
      return typeof v === "number" ? v : 0;
    },
    render: (r: AdmissionDetailsDistrictRow) => {
      const v = r[key];
      return typeof v === "number" ? v : 0;
    },
    tdStyle: numCellStyle,
    tdClassName: groupClass,
    ...compactNumericColWidth,
  }));
}

function buildAdmissionDetailsGenderHeader(): ReportHeaderCell[][] {
  const groupHeader = (label: string, className: string) => ({
    label,
    colSpan: GENDER_COLS_PER_GROUP,
    className,
    align: "center" as const,
  });
  const metricPair = (className: string) => [
    { label: "Applied", colSpan: 3, className, align: "center" as const },
    { label: "Appeared", colSpan: 3, className, align: "center" as const },
  ];
  const leafRow = (prefix: GenderGroup, className: string) =>
    genderLeafCols(prefix).map(({ sortKey, headerLabel }) => ({
      label: headerLabel,
      sortKey: String(sortKey),
      className,
      align: "center" as const,
    }));
  return [
    [
      { label: "District", rowSpan: 3, sortKey: "district_name", align: "left" },
      groupHeader("Kutir (Seva + Shiksha)", COL_GROUP_KUTIR),
      groupHeader("Non-Kutir", COL_GROUP_NON_KUTIR),
      groupHeader("Total", COL_GROUP_TOTAL),
      {
        label: "% Appeared",
        rowSpan: 3,
        sortKey: "pct_appeared",
        align: "center",
      },
    ],
    [
      ...metricPair(COL_GROUP_KUTIR),
      ...metricPair(COL_GROUP_NON_KUTIR),
      ...metricPair(COL_GROUP_TOTAL),
    ],
    [
      ...leafRow("kutir", COL_GROUP_KUTIR),
      ...leafRow("non_kutir", COL_GROUP_NON_KUTIR),
      ...leafRow("total", COL_GROUP_TOTAL),
    ],
  ];
}

const ADMISSION_DETAILS_GENDER_COLUMNS: ReportCol<AdmissionDetailsDistrictRow>[] = [
  {
    key: "district_name",
    label: "District",
    sortable: true,
    sortValue: (r) => r.district_name,
    render: (r) => (
      <span className="admission-details-district-label" title={r.district_name}>
        {r.district_name}
      </span>
    ),
    tdStyle: { textAlign: "left", fontWeight: 600 },
    ...districtColWidth,
    nowrap: true,
  },
  ...buildGenderGroupCols("kutir", COL_GROUP_KUTIR),
  ...buildGenderGroupCols("non_kutir", COL_GROUP_NON_KUTIR),
  ...buildGenderGroupCols("total", COL_GROUP_TOTAL),
  {
    key: "pct_appeared",
    label: "% appeared",
    sortable: true,
    sortValue: (r) => r.pct_appeared ?? -1,
    render: (r) => pctLabel(r.pct_appeared),
    csvValue: (r) => pctLabel(r.pct_appeared),
    tdStyle: numCellStyle,
    ...pctColWidth,
  },
];

const ADMISSION_DETAILS_HEADER: ReportHeaderCell[][] = [
  [
    { label: "District", rowSpan: 2, sortKey: "district_name", align: "left" },
    {
      label: "Kutir (Seva + Shiksha)",
      colSpan: 2,
      className: COL_GROUP_KUTIR,
      align: "center",
    },
    { label: "Non-Kutir", colSpan: 2, className: COL_GROUP_NON_KUTIR, align: "center" },
    { label: "Total", colSpan: 2, className: COL_GROUP_TOTAL, align: "center" },
    {
      label: "% Appeared",
      rowSpan: 2,
      sortKey: "pct_appeared",
      align: "center",
    },
  ],
  [
    { label: "Applied", sortKey: "kutir_applied", className: COL_GROUP_KUTIR, align: "center" },
    { label: "Appeared", sortKey: "kutir_appeared", className: COL_GROUP_KUTIR, align: "center" },
    {
      label: "Applied",
      sortKey: "non_kutir_applied",
      className: COL_GROUP_NON_KUTIR,
      align: "center",
    },
    {
      label: "Appeared",
      sortKey: "non_kutir_appeared",
      className: COL_GROUP_NON_KUTIR,
      align: "center",
    },
    { label: "Applied", sortKey: "total_applied", className: COL_GROUP_TOTAL, align: "center" },
    { label: "Appeared", sortKey: "total_appeared", className: COL_GROUP_TOTAL, align: "center" },
  ],
];

const KUTIR_NON_KUTIR_METRICS = ["Applied", "Appeared", "% Appeared"] as const;

type KutirNonKutirSide = "kutir" | "non_kutir" | "total";

function kutirNonKutirMetricHeaderCells(
  side: KutirNonKutirSide,
  className: string,
): ReportHeaderCell[] {
  const appliedKey =
    side === "kutir"
      ? "kutir_applied"
      : side === "non_kutir"
        ? "non_kutir_applied"
        : "total_applied";
  const appearedKey =
    side === "kutir"
      ? "kutir_appeared"
      : side === "non_kutir"
        ? "non_kutir_appeared"
        : "total_appeared";
  const pctKey =
    side === "kutir" ? "kutir_pct" : side === "non_kutir" ? "non_kutir_pct" : "total_pct";
  return KUTIR_NON_KUTIR_METRICS.map((label) => ({
    label,
    className,
    align: "center" as const,
    ...(label === "Applied"
      ? { sortKey: appliedKey }
      : label === "Appeared"
        ? { sortKey: appearedKey }
        : { sortKey: pctKey }),
  }));
}

const ADMISSION_DETAILS_KUTIR_NON_KUTIR_HEADER: ReportHeaderCell[][] = [
  [
    { label: "District", rowSpan: 2, sortKey: "district_name", align: "left" },
    {
      label: "Kutir (Seva + Shiksha)",
      colSpan: 3,
      className: COL_GROUP_KUTIR,
      align: "center",
    },
    { label: "Non-Kutir", colSpan: 3, className: COL_GROUP_NON_KUTIR, align: "center" },
    { label: "Total", colSpan: 3, className: COL_GROUP_TOTAL, align: "center" },
  ],
  [
    ...kutirNonKutirMetricHeaderCells("kutir", COL_GROUP_KUTIR),
    ...kutirNonKutirMetricHeaderCells("non_kutir", COL_GROUP_NON_KUTIR),
    ...kutirNonKutirMetricHeaderCells("total", COL_GROUP_TOTAL),
  ],
];

const ADMISSION_DETAILS_KUTIR_NON_KUTIR_COLUMNS: ReportCol<AdmissionDetailsDistrictRow>[] = [
  {
    key: "district_name",
    label: "District",
    sortable: true,
    sortValue: (r) => r.district_name,
    render: (r) => (
      <span className="admission-details-district-label" title={r.district_name}>
        {r.district_name}
      </span>
    ),
    tdStyle: { textAlign: "left", fontWeight: 600 },
    ...districtColWidth,
    nowrap: true,
  },
  {
    key: "kutir_applied",
    label: "Applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_KUTIR,
    ...compactNumericColWidth,
  },
  {
    key: "kutir_appeared",
    label: "Appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_KUTIR,
    ...compactNumericColWidth,
  },
  {
    key: "kutir_pct",
    label: "% Appeared",
    sortable: true,
    sortValue: (r) => sidePctAppeared(r.kutir_applied, r.kutir_appeared) ?? -1,
    render: (r) => pctLabel(sidePctAppeared(r.kutir_applied, r.kutir_appeared)),
    csvValue: (r) => pctLabel(sidePctAppeared(r.kutir_applied, r.kutir_appeared)),
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_KUTIR,
    ...pctColWidth,
  },
  {
    key: "non_kutir_applied",
    label: "Applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_NON_KUTIR,
    ...compactNumericColWidth,
  },
  {
    key: "non_kutir_appeared",
    label: "Appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_NON_KUTIR,
    ...compactNumericColWidth,
  },
  {
    key: "non_kutir_pct",
    label: "% Appeared",
    sortable: true,
    sortValue: (r) => sidePctAppeared(r.non_kutir_applied, r.non_kutir_appeared) ?? -1,
    render: (r) => pctLabel(sidePctAppeared(r.non_kutir_applied, r.non_kutir_appeared)),
    csvValue: (r) => pctLabel(sidePctAppeared(r.non_kutir_applied, r.non_kutir_appeared)),
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_NON_KUTIR,
    ...pctColWidth,
  },
  {
    key: "total_applied",
    label: "Applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_TOTAL,
    ...compactNumericColWidth,
  },
  {
    key: "total_appeared",
    label: "Appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_TOTAL,
    ...compactNumericColWidth,
  },
  {
    key: "total_pct",
    label: "% Appeared",
    sortable: true,
    sortValue: (r) => sidePctAppeared(r.total_applied, r.total_appeared) ?? -1,
    render: (r) => pctLabel(sidePctAppeared(r.total_applied, r.total_appeared)),
    csvValue: (r) => pctLabel(sidePctAppeared(r.total_applied, r.total_appeared)),
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_TOTAL,
    ...pctColWidth,
  },
];

const ADMISSION_DETAILS_COLUMNS: ReportCol<AdmissionDetailsDistrictRow>[] = [
  {
    key: "district_name",
    label: "District",
    sortable: true,
    sortValue: (r) => r.district_name,
    render: (r) => (
      <span className="admission-details-district-label" title={r.district_name}>
        {r.district_name}
      </span>
    ),
    tdStyle: { textAlign: "left", fontWeight: 600 },
    ...districtColWidth,
    nowrap: true,
  },
  {
    key: "kutir_applied",
    label: "Kutir applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_KUTIR,
    ...numericColWidth,
  },
  {
    key: "kutir_appeared",
    label: "Kutir appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_KUTIR,
    ...numericColWidth,
  },
  {
    key: "non_kutir_applied",
    label: "Non-kutir applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_NON_KUTIR,
    ...numericColWidth,
  },
  {
    key: "non_kutir_appeared",
    label: "Non-kutir appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_NON_KUTIR,
    ...numericColWidth,
  },
  {
    key: "total_applied",
    label: "Total applied",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_TOTAL,
    ...numericColWidth,
  },
  {
    key: "total_appeared",
    label: "Total appeared",
    sortable: true,
    tdStyle: numCellStyle,
    tdClassName: COL_GROUP_TOTAL,
    ...numericColWidth,
  },
  {
    key: "pct_appeared",
    label: "% appeared",
    sortable: true,
    sortValue: (r) => r.pct_appeared ?? -1,
    render: (r) => pctLabel(r.pct_appeared),
    csvValue: (r) => pctLabel(r.pct_appeared),
    tdStyle: numCellStyle,
    ...pctColWidth,
  },
];

function admissionDetailsExportFooterRow(
  rows: AdmissionDetailsDistrictRow[],
  viewMode: AdmissionDetailsViewMode,
  columns: ReportCol<AdmissionDetailsDistrictRow>[],
): string[] {
  const totals = sumRows(rows);
  const genderTotals = sumGenderRows(rows);
  const totalPct =
    totals.total_applied > 0
      ? Math.round((totals.total_appeared / totals.total_applied) * 1000) / 10
      : null;

  return columns.map((col) => {
    if (col.key === "district_name") return "Total";
    if (col.key === "pct_appeared") return pctLabel(totalPct);
    if (col.key === "kutir_pct") {
      return pctLabel(sidePctAppeared(totals.kutir_applied, totals.kutir_appeared));
    }
    if (col.key === "non_kutir_pct") {
      return pctLabel(sidePctAppeared(totals.non_kutir_applied, totals.non_kutir_appeared));
    }
    if (col.key === "total_pct") {
      return pctLabel(sidePctAppeared(totals.total_applied, totals.total_appeared));
    }
    const tally = totals[col.key as keyof ReturnType<typeof sumRows>];
    if (typeof tally === "number") return String(tally);
    if (viewMode === "by_gender") {
      const g = genderTotals[col.key as keyof ReturnType<typeof sumGenderRows>];
      if (typeof g === "number") return String(g);
    }
    return "";
  });
}

function sumRows(rows: AdmissionDetailsDistrictRow[]) {
  return rows.reduce(
    (acc, r) => ({
      kutir_applied: acc.kutir_applied + r.kutir_applied,
      kutir_appeared: acc.kutir_appeared + r.kutir_appeared,
      non_kutir_applied: acc.non_kutir_applied + r.non_kutir_applied,
      non_kutir_appeared: acc.non_kutir_appeared + r.non_kutir_appeared,
      total_applied: acc.total_applied + r.total_applied,
      total_appeared: acc.total_appeared + r.total_appeared,
    }),
    {
      kutir_applied: 0,
      kutir_appeared: 0,
      non_kutir_applied: 0,
      non_kutir_appeared: 0,
      total_applied: 0,
      total_appeared: 0,
    },
  );
}

function sumGenderRows(rows: AdmissionDetailsDistrictRow[]) {
  return rows.reduce(
    (acc, r) => ({
      kutir_boys_applied: acc.kutir_boys_applied + (r.kutir_boys_applied ?? 0),
      kutir_boys_appeared: acc.kutir_boys_appeared + (r.kutir_boys_appeared ?? 0),
      kutir_girls_applied: acc.kutir_girls_applied + (r.kutir_girls_applied ?? 0),
      kutir_girls_appeared: acc.kutir_girls_appeared + (r.kutir_girls_appeared ?? 0),
      non_kutir_boys_applied: acc.non_kutir_boys_applied + (r.non_kutir_boys_applied ?? 0),
      non_kutir_boys_appeared: acc.non_kutir_boys_appeared + (r.non_kutir_boys_appeared ?? 0),
      non_kutir_girls_applied: acc.non_kutir_girls_applied + (r.non_kutir_girls_applied ?? 0),
      non_kutir_girls_appeared: acc.non_kutir_girls_appeared + (r.non_kutir_girls_appeared ?? 0),
      total_boys_applied: acc.total_boys_applied + (r.total_boys_applied ?? 0),
      total_boys_appeared: acc.total_boys_appeared + (r.total_boys_appeared ?? 0),
      total_girls_applied: acc.total_girls_applied + (r.total_girls_applied ?? 0),
      total_girls_appeared: acc.total_girls_appeared + (r.total_girls_appeared ?? 0),
    }),
    {
      kutir_boys_applied: 0,
      kutir_boys_appeared: 0,
      kutir_girls_applied: 0,
      kutir_girls_appeared: 0,
      non_kutir_boys_applied: 0,
      non_kutir_boys_appeared: 0,
      non_kutir_girls_applied: 0,
      non_kutir_girls_appeared: 0,
      total_boys_applied: 0,
      total_boys_appeared: 0,
      total_girls_applied: 0,
      total_girls_appeared: 0,
    },
  );
}

type AdmissionDetailsViewMode = "default" | "by_gender" | "kutir_non_kutir";

function AdmissionDetailsFooter({
  rows,
  viewMode,
}: {
  rows: AdmissionDetailsDistrictRow[];
  viewMode: AdmissionDetailsViewMode;
}) {
  const totals = useMemo(() => sumRows(rows), [rows]);
  const genderTotals = useMemo(() => sumGenderRows(rows), [rows]);
  const totalPct =
    totals.total_applied > 0
      ? Math.round((totals.total_appeared / totals.total_applied) * 1000) / 10
      : null;

  if (viewMode === "kutir_non_kutir") {
    const kutirPct = sidePctAppeared(totals.kutir_applied, totals.kutir_appeared);
    const nonKutirPct = sidePctAppeared(totals.non_kutir_applied, totals.non_kutir_appeared);
    const aggregatePct = sidePctAppeared(totals.total_applied, totals.total_appeared);
    return (
      <tr>
        <td className="admission-details-district-cell" style={{ textAlign: "left" }}>
          Total
        </td>
        <td className={COL_GROUP_KUTIR} style={numCellStyle}>
          {totals.kutir_applied}
        </td>
        <td className={COL_GROUP_KUTIR} style={numCellStyle}>
          {totals.kutir_appeared}
        </td>
        <td className={COL_GROUP_KUTIR} style={numCellStyle}>
          {pctLabel(kutirPct)}
        </td>
        <td className={COL_GROUP_NON_KUTIR} style={numCellStyle}>
          {totals.non_kutir_applied}
        </td>
        <td className={COL_GROUP_NON_KUTIR} style={numCellStyle}>
          {totals.non_kutir_appeared}
        </td>
        <td className={COL_GROUP_NON_KUTIR} style={numCellStyle}>
          {pctLabel(nonKutirPct)}
        </td>
        <td className={COL_GROUP_TOTAL} style={numCellStyle}>
          {totals.total_applied}
        </td>
        <td className={COL_GROUP_TOTAL} style={numCellStyle}>
          {totals.total_appeared}
        </td>
        <td className={COL_GROUP_TOTAL} style={numCellStyle}>
          {pctLabel(aggregatePct)}
        </td>
      </tr>
    );
  }

  if (viewMode === "by_gender") {
    const renderGroup = (prefix: GenderGroup, className: string) =>
      genderLeafCols(prefix).map(({ key }) => {
        const isAggregate =
          key === groupAppliedTotalKey(prefix) || key === groupAppearedTotalKey(prefix);
        const value = isAggregate
          ? totals[key as keyof typeof totals]
          : genderTotals[key as keyof typeof genderTotals];
        return (
          <td key={String(key)} className={className} style={numCellStyle}>
            {value}
          </td>
        );
      });

    return (
      <tr>
        <td className="admission-details-district-cell" style={{ textAlign: "left" }}>
          Total
        </td>
        {renderGroup("kutir", COL_GROUP_KUTIR)}
        {renderGroup("non_kutir", COL_GROUP_NON_KUTIR)}
        {renderGroup("total", COL_GROUP_TOTAL)}
        <td style={numCellStyle}>{pctLabel(totalPct)}</td>
      </tr>
    );
  }

  return (
    <tr>
      <td className="admission-details-district-cell" style={{ textAlign: "left" }}>
        Total
      </td>
      <td className={COL_GROUP_KUTIR} style={numCellStyle}>
        {totals.kutir_applied}
      </td>
      <td className={COL_GROUP_KUTIR} style={numCellStyle}>
        {totals.kutir_appeared}
      </td>
      <td className={COL_GROUP_NON_KUTIR} style={numCellStyle}>
        {totals.non_kutir_applied}
      </td>
      <td className={COL_GROUP_NON_KUTIR} style={numCellStyle}>
        {totals.non_kutir_appeared}
      </td>
      <td className={COL_GROUP_TOTAL} style={numCellStyle}>
        {totals.total_applied}
      </td>
      <td className={COL_GROUP_TOTAL} style={numCellStyle}>
        {totals.total_appeared}
      </td>
      <td style={numCellStyle}>{pctLabel(totalPct)}</td>
    </tr>
  );
}

export default function AdmissionDetailsReportPage() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [examTypeId, setExamTypeId] = useState<FilterId>("");
  const [byGender, setByGender] = useState(false);
  const [byKutirNonKutir, setByKutirNonKutir] = useState(false);

  const { data: examTypes = [] } = useQuery({
    queryKey: ["exam-types"],
    queryFn: listExamTypes,
  });

  const params = useMemo(
    () => ({
      school_start_year: year,
      ...(examTypeId !== "" ? { exam_type_id: Number(examTypeId) } : {}),
      ...(byGender ? { by_gender: true } : {}),
    }),
    [year, examTypeId, byGender],
  );

  const activeFilterCount = countActiveFilters(
    year !== CURRENT_YEAR ? year : "",
    examTypeId,
    byGender,
    byKutirNonKutir,
  );

  const viewMode: AdmissionDetailsViewMode = byGender
    ? "by_gender"
    : byKutirNonKutir
      ? "kutir_non_kutir"
      : "default";

  const { data, isLoading, error } = useQuery({
    queryKey: ["admission-details", params],
    queryFn: () => fetchAdmissionDetails(params),
  });

  const rows = data?.rows ?? [];

  const examTypeLabel =
    examTypeId !== ""
      ? examTypes.find((et) => et.id === Number(examTypeId))?.name
      : undefined;

  const exportSubtitle = useMemo(() => {
    const parts = [`School year ${year}-${String(year + 1).slice(2)}`];
    if (examTypeLabel) parts.push(`Exam type: ${examTypeLabel}`);
    if (viewMode === "by_gender") parts.push("By gender");
    if (viewMode === "kutir_non_kutir") parts.push("Kutir vs. Non-Kutir");
    return parts.join(" · ");
  }, [year, examTypeLabel, viewMode]);

  const exportFilename = useMemo(() => {
    const base = `admission-details-${year}-${String(year + 1).slice(2)}`;
    if (viewMode === "by_gender") return `${base}-by-gender`;
    if (viewMode === "kutir_non_kutir") return `${base}-kutir-vs-non-kutir`;
    return base;
  }, [year, viewMode]);

  const tableColumns =
    viewMode === "by_gender"
      ? ADMISSION_DETAILS_GENDER_COLUMNS
      : viewMode === "kutir_non_kutir"
        ? ADMISSION_DETAILS_KUTIR_NON_KUTIR_COLUMNS
        : ADMISSION_DETAILS_COLUMNS;
  const headerRows =
    viewMode === "by_gender"
      ? buildAdmissionDetailsGenderHeader()
      : viewMode === "kutir_non_kutir"
        ? ADMISSION_DETAILS_KUTIR_NON_KUTIR_HEADER
        : ADMISSION_DETAILS_HEADER;

  const exportFooterRow = useMemo(
    () =>
      rows.length > 0
        ? admissionDetailsExportFooterRow(rows, viewMode, tableColumns)
        : undefined,
    [rows, viewMode, tableColumns],
  );

  const filters = (
    <>
      <div className="admission-details-report-filter-field">
        <label htmlFor="admission-details-school-year">School year</label>
        <select
          id="admission-details-school-year"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {[CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR].map((y) => (
            <option key={y} value={y}>
              {y}-{String(y + 1).slice(2)}
            </option>
          ))}
        </select>
      </div>
      <div className="admission-details-report-filter-field">
        <label htmlFor="admission-details-exam-type">Exam type</label>
        <select
          id="admission-details-exam-type"
          value={examTypeId}
          onChange={(e) =>
            setExamTypeId(e.target.value === "" ? "" : Number(e.target.value))
          }
        >
          <option value="">All exam types</option>
          {examTypes.map((et) => (
            <option key={et.id} value={et.id}>
              {et.name}
            </option>
          ))}
        </select>
      </div>
      <div className="admission-details-report-filter-field admission-details-report-filter-checkbox">
        <label htmlFor="admission-details-by-gender">
          <input
            id="admission-details-by-gender"
            type="checkbox"
            checked={byGender}
            onChange={(e) => {
              const checked = e.target.checked;
              setByGender(checked);
              if (checked) setByKutirNonKutir(false);
            }}
          />
          By gender
        </label>
      </div>
      <div className="admission-details-report-filter-field admission-details-report-filter-checkbox">
        <label htmlFor="admission-details-kutir-vs-non-kutir">
          <input
            id="admission-details-kutir-vs-non-kutir"
            type="checkbox"
            checked={byKutirNonKutir}
            onChange={(e) => {
              const checked = e.target.checked;
              setByKutirNonKutir(checked);
              if (checked) setByGender(false);
            }}
          />
          Kutir vs. Non-Kutir
        </label>
      </div>
    </>
  );

  return (
    <ReportPageShell
      className="admission-details-report-page"
      header={<ReportPageHeader title="Admission Details" />}
      filters={filters}
      activeFilterCount={activeFilterCount}
      isLoading={isLoading}
      error={error ? "Could not load admission details. Try again." : undefined}
      isEmpty={!isLoading && rows.length === 0}
      emptyMessage={`No admission exam records for ${year}-${String(year + 1).slice(2)}.`}
      toolbar={
        rows.length > 0 ? (
          <div className="admission-details-toolbar">
            <RowCountBadge count={rows.length} />
            <span style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
              districts
            </span>
          </div>
        ) : undefined
      }
    >
      {rows.length > 0 ? (
        <ReportTable
          className={[
            "admission-details-table",
            viewMode === "by_gender" ? "admission-details-table--by-gender" : "",
            viewMode === "kutir_non_kutir" ? "admission-details-table--kutir-vs-non-kutir" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          columns={tableColumns}
          headerRows={headerRows}
          data={rows}
          rowKey={(r) => r.district_id}
          footer={<AdmissionDetailsFooter rows={rows} viewMode={viewMode} />}
          tableLayout="fixed"
          exportFilename={exportFilename}
          printTitle="Admission Details"
          exportSubtitle={exportSubtitle}
          exportFooterRow={exportFooterRow}
        />
      ) : null}
    </ReportPageShell>
  );
}