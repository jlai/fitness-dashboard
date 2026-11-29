"use client";

import { useState } from "react";
import { Slider } from "@mui/material";
import { formatSleepWindowMinute } from "@/flex-goals/sleep";
import {
  SLEEP_WINDOW_MAX,
  SLEEP_WINDOW_MIN,
  type FlexGoal,
} from "@/flex-goals/types";

type SleepWindow = NonNullable<FlexGoal["sleepWindow"]>;

const DAY = 24 * 60;
// Storage uses minutes from 6 PM. The slider starts two hours later.
const START = 2 * 60;
const END = START + DAY;

function sliderMinute(offset: number, edge: number) {
  const minute = START + ((offset - START + DAY) % DAY);
  return minute === START ? edge : minute;
}

function timeLabel(offset: number) {
  return (offset - SLEEP_WINDOW_MIN) % DAY === 0
    ? "Midnight"
    : formatSleepWindowMinute(offset);
}

function sleepTimeLabel(offset: number, index: number) {
  return `${index === 0 ? "Bed time" : "Wake time"} before ${timeLabel(offset)}`;
}

export function SleepTimeControls({
  value,
  onChange,
}: {
  value: SleepWindow | null;
  onChange: (window: SleepWindow | null) => void;
}) {
  const [bedtime, wakeTime] = value ?? [START, END];
  const [edges, setEdges] = useState<SleepWindow>([START, END]);
  const [firstAtTie, setFirstAtTie] = useState(0);
  const bed = value ? sliderMinute(bedtime, edges[0]) : START;
  const wake = value ? sliderMinute(wakeTime, edges[1]) : END;
  const reversed = bed === wake ? firstAtTie === 1 : bed > wake;
  const positions = reversed ? [wake, bed] : [bed, wake];
  const label = (minute: number, thumb: number) =>
    sleepTimeLabel(minute, reversed ? 1 - thumb : thumb);

  return (
    <div className="w-full px-3 pb-3">
      <h3>
        Allowable bed and wake times {"\u00b7"}{" "}
        {value ? value.map(sleepTimeLabel).join(" \u00b7 ") : "Any time"}
      </h3>
      <Slider
        sx={{ display: "block", maxWidth: "80%", mx: "auto" }}
        min={START}
        max={END}
        step={30}
        track={reversed ? "inverted" : "normal"}
        value={positions}
        onChange={(event, next, thumb) => {
          if (!Array.isArray(next)) return;
          if (next[0] === START && next[1] === END) {
            setEdges([START, END]);
            onChange(null);
            return;
          }
          // MUI sorts the new positions. The stationary cutoff identifies
          // the moving handle even when it crosses the other one.
          const movingBed =
            bed === wake
              ? (event.type === "keydown" || event.type === "change"
                  ? thumb
                  : 0) === (reversed ? 1 : 0)
              : next.includes(wake);
          const fixed = movingBed ? wake : bed;
          const moved = next[0] === fixed ? next[1] : next[0];
          if (moved === fixed) setFirstAtTie(movingBed ? 0 : 1);
          if (moved === START || moved === END) {
            setEdges((previous) =>
              movingBed ? [moved, previous[1]] : [previous[0], moved],
            );
          }
          const span =
            ((movingBed ? fixed - moved : moved - fixed) + DAY) % DAY || DAY;
          // Persist an inverted selection as a wake cutoff on the following day.
          const updated: SleepWindow = movingBed
            ? [wakeTime - span, wakeTime]
            : [bedtime, bedtime + span];
          if (updated[0] < SLEEP_WINDOW_MIN || updated[1] > SLEEP_WINDOW_MAX) {
            const shift = updated[0] < SLEEP_WINDOW_MIN ? DAY : -DAY;
            updated[0] += shift;
            updated[1] += shift;
          }
          onChange(updated);
        }}
        getAriaLabel={(thumb) => label(positions[thumb], thumb)}
        getAriaValueText={timeLabel}
        valueLabelFormat={label}
        valueLabelDisplay="auto"
        marks={[
          { value: START, label: timeLabel(START) },
          { value: 360, label: "Midnight" },
          { value: 720, label: timeLabel(720) },
          { value: 1080, label: "Noon" },
          { value: END, label: timeLabel(END) },
        ]}
      />
    </div>
  );
}
