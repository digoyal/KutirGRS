import type { DistrictStudentSlice } from "../api/reports";

const BAR_COLORS = [
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#84CC16",
  "#F97316",
  "#6366F1",
];

type Props = {
  slices: DistrictStudentSlice[];
  total: number;
};

function niceYMax(maxCount: number): number {
  if (maxCount <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(maxCount));
  const norm = maxCount / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

export default function StudentsByDistrictBarChart({ slices, total }: Props) {
  if (total === 0 || slices.length === 0) {
    return (
      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.95rem" }}>
        No students in scope for the selected filters.
      </p>
    );
  }

  const maxCount = slices[0]?.count ?? 0;
  const yMax = niceYMax(maxCount);
  const chartH = 180;
  const padL = 40;
  const padR = 12;
  const padT = 8;
  const padB = 84;
  const barW = 44;
  const barGap = 10;
  const plotW = slices.length * barW + Math.max(0, slices.length - 1) * barGap;
  const vbW = padL + plotW + padR;
  const vbH = padT + chartH + padB;
  const baselineY = padT + chartH;

  const yTicks = [0, yMax / 2, yMax];

  return (
    <div
      className="students-by-district-bar"
      style={{ minWidth: 0, width: "100%" }}
    >
      <p
        style={{
          margin: "0 0 8px",
          fontSize: "0.82rem",
          fontWeight: 600,
          color: "var(--text-secondary)",
        }}
      >
        Students by district ({total.toLocaleString("en-IN")} total)
      </p>
      <div
        className="students-by-district-bar-scroll"
        style={{
          overflowX: "auto",
          overflowY: "visible",
          WebkitOverflowScrolling: "touch",
          minWidth: 0,
          maxWidth: "100%",
        }}
      >
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          role="img"
          aria-label="Students by district bar chart"
          style={{
            display: "block",
            minWidth: Math.min(vbW, 280),
            width: Math.max(vbW, 280),
            height: "auto",
          }}
        >
          {yTicks.map((tick) => {
            const y = baselineY - (tick / yMax) * chartH;
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="var(--border, #e5e7eb)"
                  strokeWidth={tick === 0 ? 1 : 0.5}
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                />
                <text
                  x={padL - 6}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={9}
                  fill="var(--text-secondary)"
                >
                  {tick.toLocaleString("en-IN")}
                </text>
              </g>
            );
          })}

          {slices.map((slice, i) => {
            const x = padL + i * (barW + barGap);
            const barH = yMax > 0 ? (slice.count / yMax) * chartH : 0;
            const y = baselineY - barH;
            const color = BAR_COLORS[i % BAR_COLORS.length];
            return (
              <g key={slice.district_id}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(barH, 0)}
                  fill={color}
                  rx={3}
                >
                  <title>
                    {slice.district_name}: {slice.count} ({slice.percent}%)
                  </title>
                </rect>
                <text
                  x={x + barW / 2}
                  y={baselineY + 6}
                  textAnchor="end"
                  fontSize={9}
                  fontWeight={600}
                  fill="var(--text-primary)"
                  transform={`rotate(-42 ${x + barW / 2} ${baselineY + 6})`}
                >
                  {slice.district_name}
                </text>
                <text
                  x={x + barW / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize={8}
                  fontWeight={600}
                  fill="var(--text-primary)"
                >
                  {slice.count.toLocaleString("en-IN")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}