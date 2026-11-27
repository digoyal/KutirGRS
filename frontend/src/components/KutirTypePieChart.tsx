import type { KutirTypeSlice } from "../api/reports";
import ReportBreakdownDonutChart, { type DonutBreakdownSlice } from "./ReportBreakdownDonutChart";

const SLICE_COLORS: Record<string, string> = {
  "Seva Kutir": "#F6C343",
  "Shiksha Kutir": "#E85D4F",
  "Non-Kutir": "#8B5CF6",
};

const FALLBACK_COLORS = ["#F97316", "#EC4899", "#06B6D4", "#84CC16"];

function colorForType(kutirType: string, index: number): string {
  return SLICE_COLORS[kutirType] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

type Props = {
  slices: KutirTypeSlice[];
  total: number;
};

export default function KutirTypePieChart({ slices, total }: Props) {
  const mapped: DonutBreakdownSlice[] = slices.map((s) => ({
    sliceKey: s.kutir_type,
    label: s.kutir_type,
    count: s.count,
    percent: s.percent,
  }));

  return (
    <ReportBreakdownDonutChart
      className="kutir-type-pie"
      slices={mapped}
      total={total}
      centerLabel="Kutirs"
      emptyMessage="No kutirs in scope for the selected filters."
      ariaLabel="Kutirs by type donut chart"
      colorForSlice={colorForType}
    />
  );
}