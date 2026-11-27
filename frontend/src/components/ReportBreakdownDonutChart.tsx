import { useId, useSyncExternalStore } from "react";

export type DonutBreakdownSlice = {
  sliceKey: string;
  label: string;
  count: number;
  percent: number;
};

type Props = {
  slices: DonutBreakdownSlice[];
  total: number;
  centerLabel: string;
  emptyMessage: string;
  ariaLabel: string;
  colorForSlice: (label: string, index: number) => string;
  className?: string;
};

function useMobileNarrow() {
  return useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia("(max-width: 640px)");
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(max-width: 640px)").matches,
    () => false,
  );
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function donutSlicePath(
  cx: number,
  cy: number,
  rOut: number,
  rIn: number,
  startDeg: number,
  endDeg: number,
): string {
  if (endDeg - startDeg >= 359.99) {
    const top = polar(cx, cy, rOut, 0);
    const topIn = polar(cx, cy, rIn, 0);
    return [
      `M ${top.x} ${top.y}`,
      `A ${rOut} ${rOut} 0 1 1 ${top.x - 0.01} ${top.y}`,
      `L ${topIn.x - 0.01} ${topIn.y}`,
      `A ${rIn} ${rIn} 0 1 0 ${topIn.x} ${topIn.y}`,
      "Z",
    ].join(" ");
  }
  const outerStart = polar(cx, cy, rOut, startDeg);
  const outerEnd = polar(cx, cy, rOut, endDeg);
  const innerEnd = polar(cx, cy, rIn, endDeg);
  const innerStart = polar(cx, cy, rIn, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}

type LabelLayout = {
  x: number;
  y: number;
  textAnchor: "start" | "middle" | "end";
};

function labelLayout(
  cx: number,
  cy: number,
  midDeg: number,
  rOut: number,
  lineLabel: string,
  countLine: string,
  fontSize: number,
  vbW: number,
  vbH: number,
  pad: number,
): LabelLayout {
  const labelR = rOut * 1.48;
  let { x, y } = polar(cx, cy, labelR, midDeg);

  const deg = ((midDeg % 360) + 360) % 360;
  const nudge = fontSize * 0.35;
  let textAnchor: "start" | "middle" | "end" = "middle";
  if (deg > 35 && deg < 145) {
    textAnchor = "start";
    x += nudge;
  } else if (deg > 215 && deg < 325) {
    textAnchor = "end";
    x -= nudge;
  }

  const typeW = lineLabel.length * fontSize * 0.52;
  const countW = countLine.length * fontSize * 0.48;
  const blockW = Math.max(typeW, countW);
  const lineH = fontSize * 2.55;

  if (textAnchor === "middle") {
    const half = blockW / 2;
    x = Math.min(Math.max(x, pad + half), vbW - pad - half);
  } else if (textAnchor === "start") {
    x = Math.min(Math.max(x, pad), vbW - pad - blockW);
  } else {
    x = Math.min(Math.max(x, pad + blockW), vbW - pad);
  }

  y = Math.min(Math.max(y, pad + lineH / 2), vbH - pad - lineH / 2);

  return { x, y, textAnchor };
}

function centerLabelMetrics(rIn: number, countText: string, centerLabel: string) {
  let labelSize = 11;
  let countSize = 9;
  const maxWidth = (rIn - 2) * 1.9;
  const estWidth = (text: string, fontSize: number) => text.length * fontSize * 0.52;
  while (
    Math.max(estWidth(centerLabel, labelSize), estWidth(countText, countSize)) > maxWidth &&
    labelSize > 8
  ) {
    labelSize -= 1;
    countSize = Math.max(7, labelSize - 2);
  }
  const lineGap = labelSize * 0.36 + countSize * 0.34 + 2;
  return { labelSize, countSize, lineGap };
}

type SliceGeom = {
  slice: DonutBreakdownSlice;
  d: string;
  color: string;
  midDeg: number;
  sweepDeg: number;
};

export default function ReportBreakdownDonutChart({
  slices,
  total,
  centerLabel,
  emptyMessage,
  ariaLabel,
  colorForSlice,
  className,
}: Props) {
  const holeClipId = useId().replace(/:/g, "");
  const mobileNarrow = useMobileNarrow();
  const nonzero = slices.filter((s) => s.count > 0);
  let angle = 0;
  const pad = 56;
  const chartSize = 240;
  const vbW = chartSize + pad * 2;
  const vbH = chartSize + pad * 2;
  const cx = vbW / 2;
  const cy = vbH / 2;
  const rOut = 58;
  const rIn = rOut * 0.5;
  const holeClipR = rIn - 1.5;

  if (total === 0) {
    return (
      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.95rem" }}>
        {emptyMessage}
      </p>
    );
  }

  const paths: SliceGeom[] = nonzero.map((slice, i) => {
    const sweep = (slice.count / total) * 360;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    return {
      slice,
      d: donutSlicePath(cx, cy, rOut, rIn, start, end),
      color: colorForSlice(slice.label, i),
      midDeg: start + sweep / 2,
      sweepDeg: sweep,
    };
  });

  const countText = total.toLocaleString("en-IN");
  const { labelSize: centerLabelSize, countSize: centerCountSize, lineGap: centerLineGap } =
    centerLabelMetrics(rIn, countText, centerLabel);

  return (
    <div
      className={className}
      style={{
        display: "flex",
        justifyContent: "center",
        minWidth: 0,
        overflow: "visible",
        width: "100%",
      }}
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        role="img"
        aria-label={ariaLabel}
        style={{
          flex: "0 0 auto",
          maxWidth: "min(100%, 520px)",
          height: "auto",
          width: "100%",
          overflow: "visible",
        }}
      >
        <defs>
          <clipPath id={holeClipId}>
            <circle cx={cx} cy={cy} r={holeClipR} />
          </clipPath>
        </defs>

        {paths.map(({ slice, d, color }) => (
          <path
            key={slice.sliceKey}
            d={d}
            fill={color}
            stroke="#1f2937"
            strokeWidth={0.55}
            strokeLinejoin="round"
          >
            <title>
              {slice.label}: {slice.count} ({slice.percent}%)
            </title>
          </path>
        ))}

        <circle cx={cx} cy={cy} r={holeClipR} fill="var(--bg-card, #ffffff)" />

        <g clipPath={`url(#${holeClipId})`}>
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="middle"
            style={{ pointerEvents: "none" }}
          >
            <tspan
              x={cx}
              dy={-centerLineGap / 2}
              fontSize={centerLabelSize}
              fontWeight={700}
              fill="var(--text-primary, #111827)"
            >
              {centerLabel}
            </tspan>
            <tspan
              x={cx}
              dy={centerLineGap}
              fontSize={centerCountSize}
              fontWeight={600}
              fill="var(--text-secondary)"
            >
              {countText}
            </tspan>
          </text>
        </g>

        {paths.map(({ slice, color, midDeg, sweepDeg }) => {
          const edge = polar(cx, cy, rOut, midDeg);
          const elbow = polar(cx, cy, rOut * 1.12, midDeg);
          let fontSize = sweepDeg < 14 ? 8.5 : sweepDeg < 24 ? 9.5 : 10.5;
          if (mobileNarrow) {
            fontSize = Math.max(7, fontSize - 1.5);
          }
          const countLine = `${slice.count} (${slice.percent}%)`;
          const lineGap = fontSize * 1.2;
          const labelPt = labelLayout(
            cx,
            cy,
            midDeg,
            rOut,
            slice.label,
            countLine,
            fontSize,
            vbW,
            vbH,
            pad,
          );

          return (
            <g key={`label-${slice.sliceKey}`} aria-hidden>
              <polyline
                points={`${edge.x},${edge.y} ${elbow.x},${elbow.y} ${labelPt.x},${labelPt.y}`}
                fill="none"
                stroke="#374151"
                strokeWidth={0.7}
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor={labelPt.textAnchor}
                dominantBaseline="middle"
                fontSize={fontSize}
                style={{ pointerEvents: "none", overflow: "visible" }}
              >
                <tspan x={labelPt.x} dy={-lineGap / 2} fontWeight={700} fill={color}>
                  {slice.label}
                </tspan>
                <tspan x={labelPt.x} dy={lineGap} fontWeight={600} fill="#111827">
                  {countLine}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}