import type { ZoneStudentSlice } from "../api/reports";
import ReportBreakdownDonutChart, { type DonutBreakdownSlice } from "./ReportBreakdownDonutChart";

const ZONE_COLORS = [
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#84CC16",
  "#F97316",
];

function colorForZone(_zoneName: string, index: number): string {
  return ZONE_COLORS[index % ZONE_COLORS.length];
}

type Props = {
  slices: ZoneStudentSlice[];
  total: number;
};

export default function StudentsByZonePieChart({ slices, total }: Props) {
  const mapped: DonutBreakdownSlice[] = slices.map((s) => ({
    sliceKey: String(s.zone_id),
    label: s.zone_name,
    count: s.count,
    percent: s.percent,
  }));

  return (
    <div className="students-by-zone-pie-wrap" style={{ minWidth: 0, width: "100%" }}>
      <ReportBreakdownDonutChart
        className="students-by-zone-pie"
        slices={mapped}
        total={total}
        centerLabel="Students"
        emptyMessage="No kutir-linked students in scope for the selected filters."
        ariaLabel="Kutir-linked students by zone"
        colorForSlice={colorForZone}
      />
    </div>
  );
}