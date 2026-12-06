"use client";

import {
  Box,
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import dynamic from "next/dynamic";
import { Download } from "@mui/icons-material";
import { PanelGroup, Panel, PanelResizeHandle } from "react-resizable-panels";
import { bisector } from "d3-array";
import { useAtom, useAtomValue } from "jotai";
import { useMemo } from "react";
import React from "react";

import { useUnits } from "@/config/units";
import { NumberFormats } from "@/utils/number-formats";
import type { ExerciseDataPoint } from "@/api/exercise";
import {
  getExerciseAverageHeartRate,
  getExerciseCalories,
  getExerciseDataPointId,
  getExerciseDisplayName,
  getExerciseDistanceKilometers,
  getExerciseDurationMillis,
  getExerciseFromDataPoint,
} from "@/api/exercise/helpers";
import { LOCATION_READONLY } from "@/config/google-health-scopes";
import { HeaderBar } from "@/components/layout/rows";
import { ParsedTcx, Trackpoint } from "@/api/exercise/tcx";
import { FlexSpacer } from "@/components/layout/flex";
import {
  createDistanceScale,
  getDistanceSplits,
  SplitDatum,
  trackpointsHasDistances,
} from "@/utils/distances";
import { formatDuration } from "@/utils/duration-formats";
import { ACTIVITY_ICONS } from "@/config/common-ids";
import { useMissingScopes } from "@/api/auth";
import { MissingScopesAlert } from "@/components/require-scopes";
import { LogSourceInfoButton } from "@/components/log-source-info-button";

import {
  useFetchTcxAsString,
  useParsedTcx,
  useTcxDownloadUrl,
} from "./load-tcx";
import { ActivityTcxCharts } from "./charts";
import { highlightedXAtom, xScaleMeasureAtom } from "./atoms";

const LazyActivityMap = dynamic(() => import("@/components/map/activity-map"), {
  ssr: false,
});

function ActivityOverview({
  dataPoint,
  tcxString,
}: {
  dataPoint: ExerciseDataPoint;
  tcxString?: string;
}) {
  const { localizedKilometers, localizedKilometersName } = useUnits();
  const exercise = getExerciseFromDataPoint(dataPoint);

  const tcxFilename = `${getExerciseDataPointId(dataPoint)}.tcx`;
  const tcxDownloadUrl = useTcxDownloadUrl(tcxString, tcxFilename);

  const activityTypeId = exercise.exerciseType;
  const activityName = getExerciseDisplayName(exercise);
  const duration = getExerciseDurationMillis(exercise);
  const distance = getExerciseDistanceKilometers(exercise);
  const averageHeartRate = getExerciseAverageHeartRate(exercise);
  const calories = getExerciseCalories(exercise);

  const activityIcon = activityTypeId && ACTIVITY_ICONS[activityTypeId];

  return (
    <Box
      sx={{
        bgcolor: (theme) =>
          theme.palette.mode === "dark" ? "transparent" : "#f1f5f9",
        borderBottom: 2,
        borderColor: (theme) =>
          theme.palette.mode === "dark" ? "#1e293b" : "#e2e8f0",
      }}
    >
      <HeaderBar marginBlock={1} marginInline={2}>
        {activityIcon && React.createElement(activityIcon)}
        <Typography variant="h6">{activityName}</Typography>
        <div className="flex-1"></div>
        <Typography variant="h6">{formatDuration(duration)}</Typography>
        {!!distance && (
          <Typography variant="h6">
            {NumberFormats.FRACTION_DIGITS_1.format(
              localizedKilometers(distance),
            )}{" "}
            {localizedKilometersName}
          </Typography>
        )}
        {!!averageHeartRate && (
          <Typography variant="h6">
            {NumberFormats.FRACTION_DIGITS_0.format(averageHeartRate)} bpm
          </Typography>
        )}
        {!!calories && (
          <Typography variant="h6">{calories} calories</Typography>
        )}
        <Stack direction="row" alignItems="center" gap={1}>
          <LogSourceInfoButton dataPoint={dataPoint} />
          <Button
            disabled={!tcxDownloadUrl}
            {...(tcxDownloadUrl
              ? { href: tcxDownloadUrl, download: tcxFilename }
              : {})}
          >
            <Download />
            TCX
          </Button>
        </Stack>
      </HeaderBar>
    </Box>
  );
}

function MapWithPosition({
  parsedTcx,
  splits,
}: {
  parsedTcx: ParsedTcx;
  splits?: Array<SplitDatum>;
}) {
  let tracePosition: [number, number] | undefined = undefined;

  const { localizedKilometers } = useUnits();
  const x = useAtomValue(highlightedXAtom);

  if (x) {
    let index;

    if (x.type === "time") {
      const trackpointBisector = bisector<Trackpoint, Date>((d) => d.dateTime);
      index = trackpointBisector.center(parsedTcx.trackpoints, x.value);
    } else {
      const trackpointBisector = bisector<Trackpoint, number | undefined>(
        (d) => d.distanceMeters,
      );

      const cursorMeters = (1000 * x.value) / localizedKilometers(1);
      index = trackpointBisector.center(parsedTcx.trackpoints, cursorMeters);
    }

    const { longitudeDegrees, latitudeDegrees } =
      parsedTcx.trackpoints[index] ?? {};

    if (longitudeDegrees && latitudeDegrees) {
      tracePosition = [longitudeDegrees, latitudeDegrees];
    }
  }

  return (
    <LazyActivityMap
      parsedTcx={parsedTcx}
      tracePosition={tracePosition}
      splits={splits}
    />
  );
}

export function ActivityDetails({
  dataPoint,
}: {
  dataPoint: ExerciseDataPoint;
}) {
  const { distanceUnit } = useUnits();
  const [xScaleMeasure, setXScaleMeasure] = useAtom(xScaleMeasureAtom);
  const exercise = getExerciseFromDataPoint(dataPoint);
  const hasGps = Boolean(exercise.exerciseMetadata?.hasGps);
  const cannotReadLocation = useMissingScopes([LOCATION_READONLY]).length > 0;
  const tcxString = useFetchTcxAsString(
    getExerciseDataPointId(dataPoint),
    !cannotReadLocation,
  );
  const parsedTcx = useParsedTcx(tcxString);

  const hasDistances =
    parsedTcx && trackpointsHasDistances(parsedTcx.trackpoints);

  if (!hasDistances && xScaleMeasure === "distance") {
    setXScaleMeasure("time");
  }

  const distanceScale = useMemo(
    () => parsedTcx && createDistanceScale(parsedTcx.trackpoints),
    [parsedTcx],
  );

  const splits = useMemo(
    () => distanceScale && getDistanceSplits(distanceScale, distanceUnit),
    [distanceScale, distanceUnit],
  );

  const theme = useTheme();
  const isSmallOrLarger = useMediaQuery(theme.breakpoints.up("sm"));

  // Auto-switch based on screen size
  const panelDirection = isSmallOrLarger ? "horizontal" : "vertical";

  return (
    <Stack direction="column" className="min-h-0 h-full flex-1">
      <ActivityOverview dataPoint={dataPoint} tcxString={tcxString} />

      {hasGps && cannotReadLocation && (
        <div className="p-4">
          <MissingScopesAlert
            scopes={[LOCATION_READONLY]}
            message="Viewing the GPS track requires additional permissions from your Google account"
          />
        </div>
      )}

      {parsedTcx && (
        <PanelGroup direction={panelDirection} className="h-full">
          {parsedTcx.geojson && (
            <>
              <Panel id="map" className="min-h-[20px]">
                <div className="size-full">
                  <MapWithPosition parsedTcx={parsedTcx} splits={splits} />
                </div>
              </Panel>
              {panelDirection === "vertical" ? (
                <PanelResizeHandle
                  id="resize-handle"
                  className="h-[4px] bg-slate-200 bg-opacity-50"
                />
              ) : (
                <PanelResizeHandle
                  id="resize-handle"
                  className="w-[4px] bg-slate-200 bg-opacity-50"
                />
              )}
            </>
          )}
          <Panel id="charts" className="max-h-full min-h-[20px]">
            <div className="max-h-full overflow-y-auto">
              <HeaderBar>
                <FlexSpacer />
                {hasDistances && <MeasureToggle />}
              </HeaderBar>
              <ActivityTcxCharts
                dataPoint={dataPoint}
                parsedTcx={parsedTcx}
                distanceScale={distanceScale!}
                splits={splits!}
              />
            </div>
          </Panel>
        </PanelGroup>
      )}
    </Stack>
  );
}

function MeasureToggle() {
  const [xScaleMeasure, setXScaleMeasure] = useAtom(xScaleMeasureAtom);

  const handleChange = (event: any, value: typeof xScaleMeasure) => {
    if (!value) {
      return;
    }

    setXScaleMeasure(value);
  };

  return (
    <ToggleButtonGroup
      value={xScaleMeasure}
      onChange={handleChange}
      exclusive
      size="small"
    >
      <ToggleButton value="time">Time</ToggleButton>
      <ToggleButton value="distance">Distance</ToggleButton>
    </ToggleButtonGroup>
  );
}
