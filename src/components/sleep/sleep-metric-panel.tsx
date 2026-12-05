import { useId, useMemo, useState, type MouseEvent } from "react";
import { ButtonBase, Collapse, Paper, Popper, Typography } from "@mui/material";
import { ExpandLess, ExpandMore } from "@mui/icons-material";
import { AxisLeft } from "@visx/axis";
import { LinePath } from "@visx/shape";
import { scaleLinear } from "@visx/scale";
import type { ScaleTime } from "d3-scale";

import {
  SleepStageType,
  type Sleep,
} from "@generated/orval/fetch/google-health-api/models";

import { getSleepStageAt, stageLevelKey } from "@/api/sleep/helpers";
import { DateFormats } from "@/utils/date-formats";
import { FRACTION_DIGITS_1 } from "@/utils/number-formats";

import { LEVEL_NAMES } from "./levels";
import type { SleepMetricPoint, SleepMetricSeries } from "./sleep-metrics";

const PLOT_HEIGHT = 125;
const MAX_HOVER_DISTANCE = 20;
const MAX_LINE_GAP_MS = 15 * 60 * 1000;

export function SleepMetricPanel({
  series,
  sleep,
  xScale,
  width,
}: {
  series: SleepMetricSeries;
  sleep: Sleep;
  xScale: ScaleTime<number, number>;
  width: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const [hoveredTime, setHoveredTime] = useState<number>();
  const [highlight, setHighlight] = useState<SVGCircleElement | null>(null);
  const hoveredPoint = series.points.find(({ time }) => time === hoveredTime);
  const stageType =
    hoveredPoint && getSleepStageAt(sleep, hoveredPoint.time)?.type;
  const stageName =
    stageType && stageType !== SleepStageType.SLEEP_STAGE_TYPE_UNSPECIFIED
      ? LEVEL_NAMES[stageLevelKey(stageType, sleep)]
      : undefined;
  const tooltipAnchor = useMemo(
    () =>
      highlight && {
        getBoundingClientRect: () => highlight.getBoundingClientRect(),
        contextElement: highlight,
      },
    [highlight],
  );
  const values = series.points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = Math.max(1, (max - min) * 0.1);
  const yScale = scaleLinear({
    domain: [Math.max(0, min - padding), max + padding],
    range: [110, 10],
    nice: true,
  });
  const linePoints = useMemo(
    () =>
      series.points.flatMap<SleepMetricPoint | null>((point, index, points) => {
        const previous = points[index - 1];
        return previous && point.time - previous.time > MAX_LINE_GAP_MS
          ? [null, point]
          : [point];
      }),
    [series.points],
  );

  function handleMouseMove(event: MouseEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const mouseX = event.clientX - bounds.left;
    const mouseY = event.clientY - bounds.top;
    let closest: SleepMetricPoint | undefined;
    let closestDistance = MAX_HOVER_DISTANCE;

    for (const point of series.points) {
      const distance = Math.hypot(
        mouseX - (xScale(point.time) * bounds.width) / width,
        mouseY - (yScale(point.value) * bounds.height) / PLOT_HEIGHT,
      );
      if (distance <= closestDistance) {
        closest = point;
        closestDistance = distance;
      }
    }
    setHoveredTime(closest?.time);
  }

  return (
    <div>
      <Typography component="h3">
        <ButtonBase
          onClick={() => {
            setHoveredTime(undefined);
            setExpanded(!expanded);
          }}
          aria-expanded={expanded}
          aria-controls={id}
          sx={{
            width: "100%",
            justifyContent: "flex-start",
            px: 2,
            py: 1,
            gap: 1,
            color: "#cbd5e1",
          }}
        >
          {expanded ? <ExpandLess /> : <ExpandMore />}
          {series.label} ({series.unit})
        </ButtonBase>
      </Typography>
      <Collapse in={expanded} id={id}>
        <svg
          width={width}
          height={PLOT_HEIGHT}
          role="img"
          aria-label={`${series.label} during sleep`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredTime(undefined)}
        >
          <AxisLeft
            left={xScale.range()[0]}
            scale={yScale}
            numTicks={3}
            hideAxisLine
            hideTicks
            tickLabelProps={{ fill: "#cbd5e1", fontSize: 12 }}
          />
          <LinePath
            data={linePoints}
            defined={(point) => point !== null}
            x={(point) => xScale(point!.time)}
            y={(point) => yScale(point!.value)}
            stroke="#8ee3ef"
            strokeWidth={1.5}
          />
          {series.points.map((point) => (
            <circle
              key={point.time}
              cx={xScale(point.time)}
              cy={yScale(point.value)}
              r={series.points.length === 1 ? 3 : 2}
              fill="#8ee3ef"
            />
          ))}
          {hoveredPoint && (
            <circle
              ref={setHighlight}
              cx={xScale(hoveredPoint.time)}
              cy={yScale(hoveredPoint.value)}
              r={5}
              fill="#8ee3ef"
              stroke="white"
              strokeWidth={2}
              pointerEvents="none"
            />
          )}
        </svg>
      </Collapse>
      {expanded && hoveredPoint && tooltipAnchor && (
        <Popper
          open
          anchorEl={tooltipAnchor}
          placement="top"
          modifiers={[{ name: "offset", options: { offset: [0, 6] } }]}
          sx={{ pointerEvents: "none", zIndex: "tooltip" }}
        >
          <Paper elevation={4} sx={{ px: 1, py: 0.5 }}>
            {DateFormats.TIME.format(new Date(hoveredPoint.time))}:{" "}
            <b>
              {FRACTION_DIGITS_1.format(hoveredPoint.value)} {series.unit}
            </b>
            {stageName && <div>Sleep stage: {stageName}</div>}
          </Paper>
        </Popper>
      )}
    </div>
  );
}
