import type { GenderStudentSlice } from "../api/reports";
import ReportBreakdownDonutChart, { type DonutBreakdownSlice } from "./ReportBreakdownDonutChart";

/** API / DB gender values → chart display labels (keep API Boy/Girl elsewhere). */
const GENDER_DISPLAY_LABEL: Record<string, string> = {
  Boy: "Boys",
  Girl: "Girls",
};

const GENDER_COLORS: Record<string, string> = {
  Boys: "#3B82F6",
  Girls: "#EC4899",
};

const FALLBACK_COLORS = ["#8B5CF6", "#F59E0B"];

function displayLabelForGender(gender: string): string {
  return GENDER_DISPLAY_LABEL[gender] ?? gender;
}

function colorForGender(displayLabel: string, index: number): string {
  return GENDER_COLORS[displayLabel] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

type Props = {
  slices: GenderStudentSlice[];
  total: number;
};

export default function StudentsByGenderPieChart({ slices, total }: Props) {
  const mapped: DonutBreakdownSlice[] = slices.map((s) => ({
    sliceKey: s.gender,
    label: displayLabelForGender(s.gender),
    count: s.count,
    percent: s.percent,
  }));

  return (
    <div className="students-by-gender-pie-wrap" style={{ minWidth: 0, width: "100%" }}>
      <ReportBreakdownDonutChart
        className="students-by-gender-pie"
        slices={mapped}
        total={total}
        centerLabel="Students"
        emptyMessage="No kutir-linked students in scope for the selected filters."
        ariaLabel="Boys and girls among kutir-linked students"
        colorForSlice={colorForGender}
      />
    </div>
  );
}