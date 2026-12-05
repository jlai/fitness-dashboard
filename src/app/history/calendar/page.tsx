"use client";

import { SleepDetailsSettings } from "@/components/sleep/sleep-details-settings";

import { ButtonBase, IconButton, Menu, MenuItem } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { SettingsFill as SettingsIcon } from "@material-symbols-svg/react/icons/settings";
import dayjs, { Dayjs } from "dayjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtom, useAtomValue } from "jotai";
import { bindDialog, usePopupState } from "material-ui-popup-state/hooks";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Bedtime as BedtimeIcon } from "@material-symbols-svg/react/icons/bedtime";
import { DirectionsRun } from "@material-symbols-svg/react/icons/directions-run";
import {
  Alert,
  Box,
  Button,
  Divider,
  LinearProgress,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";

import { buildDatapointsQuery } from "@/api/datapoints";
import { ActivityLogDetailsDialog } from "@/app/history/activities/details/dialog";
import { buildGetExerciseQuery } from "@/api/exercise/exercise";
import {
  getSleepDataPointId,
  getSleepMinutesAsleep,
  type SleepDataPoint,
} from "@/api/sleep/helpers";
import {
  getExerciseDataPointId,
  getExerciseDisplayName,
  getExerciseDistanceKilometers,
  getExerciseDurationMillis,
  type ExerciseDataPoint,
} from "@/api/exercise/helpers";
import { useUnits } from "@/config/units";
import { RequireScopes } from "@/components/require-scopes";
import {
  MonthNavigator,
  WeekNavigator,
} from "@/components/calendar/period-navigator";
import { HeaderBar } from "@/components/layout/rows";
import { CALENDAR_STAT_LABELS } from "@/config/calendar-stats";
import {
  ACTIVITY_AND_FITNESS_READONLY,
  SLEEP_READONLY,
} from "@/config/google-health-scopes";
import { DateFormats } from "@/utils/date-formats";
import { formatMinutes } from "@/utils/duration-formats";
import { calendarPageAtom, featureFlagsAtom } from "@/storage/settings";
import { FEATURE_CALENDAR_DAY_VIEW } from "@/config/feature-flags";
import { ResponsiveDialog } from "@/components/dialogs/responsive-dialog";
import { DeleteSleepLogButton } from "@/components/sleep/delete-sleep-log-button";
import { LogSourceInfoButton } from "@/components/log-source-info-button";

const SleepDetailsDialogContent = lazy(
  () => import("@/components/sleep/sleep-details-dialog"),
);

import {
  activityStart,
  calendarDays,
  groupCalendarEvents,
  sleepEnd,
  sleepStart,
  type CalendarEvent,
} from "./calendar-data";
import { useCalendarStats, type CalendarStatValue } from "./calendar-stats";
import { CalendarStatsEditor } from "./calendar-stats-editor";
import { HourlySpark } from "./hourly-spark";
import {
  CalendarDisplaySettings,
  calendarSettingsWithDefaults,
} from "./calendar-display-settings";

import { calendarNavigationAtom } from "./day-navigation";
import { CalendarDayView } from "./day-view";

function SleepEntry({ entry }: { entry: SleepDataPoint }) {
  const popup = usePopupState({
    variant: "dialog",
    popupId: `sleep-${getSleepDataPointId(entry)}`,
  });
  const start = sleepStart(entry);
  const end = sleepEnd(entry);
  return (
    <Box component="li" sx={{ p: 1, borderRadius: 1, bgcolor: "action.hover" }}>
      <button
        type="button"
        className="block w-full text-start"
        onClick={popup.open}
      >
        <Stack direction="row" spacing={0.5} alignItems="center">
          <BedtimeIcon fontSize="small" color="secondary" />
          <Typography variant="body2">
            Sleep · {formatMinutes(getSleepMinutesAsleep(entry.sleep))}
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {start.isValid() ? DateFormats.TIME.format(start.toDate()) : "—"} –{" "}
          {DateFormats.TIME.format(end.toDate())}
        </Typography>
      </button>
      {popup.isOpen && (
        <Suspense>
          <ResponsiveDialog
            {...bindDialog(popup)}
            title={`Sleep ending ${DateFormats.formatShortDateTime(end)}`}
            titleActions={
              <>
                <LogSourceInfoButton dataPoint={entry} />
                <DeleteSleepLogButton
                  dataPoint={entry}
                  onDeleted={popup.close}
                />
                <SleepDetailsSettings />
              </>
            }
            fullWidth
            fullScreenPreferenceId="sleep"
          >
            <SleepDetailsDialogContent sleep={entry.sleep} />
          </ResponsiveDialog>
        </Suspense>
      )}
    </Box>
  );
}

const DISTANCE_FORMAT = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});

function ActivityEntryContent({ entry }: { entry: ExerciseDataPoint }) {
  const units = useUnits();
  const distance = getExerciseDistanceKilometers(entry.exercise);
  return (
    <Box sx={{ whiteSpace: "normal" }}>
      <Stack direction="row" spacing={0.5} alignItems="center">
        <DirectionsRun fontSize="small" color="primary" />
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {getExerciseDisplayName(entry.exercise)}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {DateFormats.TIME.format(activityStart(entry).toDate())} ·{" "}
        {distance !== undefined
          ? `${DISTANCE_FORMAT.format(units.localizedKilometers(distance))} ${units.localizedKilometersName}`
          : formatMinutes(getExerciseDurationMillis(entry.exercise) / 60000)}
      </Typography>
    </Box>
  );
}

function ActivityEntry({
  entry,
  onClick,
}: {
  entry: ExerciseDataPoint;
  onClick: () => void;
}) {
  return (
    <Box component="li" sx={{ p: 1, borderRadius: 1, bgcolor: "action.hover" }}>
      <button
        type="button"
        className="block w-full text-start"
        onClick={onClick}
      >
        <ActivityEntryContent entry={entry} />
      </button>
    </Box>
  );
}

function DayStats({ stats }: { stats: CalendarStatValue[] }) {
  return (
    <Stack component="dl" spacing={1} sx={{ m: 0, px: 1 }}>
      {stats.map(({ dataType, text, goal, hourly }) => (
        <Stack
          key={dataType}
          direction="row"
          justifyContent="space-between"
          flexWrap="wrap"
          columnGap={1}
        >
          <Typography component="dt" variant="caption" color="text.secondary">
            {CALENDAR_STAT_LABELS[dataType]}
          </Typography>
          <Typography
            component="dd"
            variant="caption"
            color={goal ? "text.secondary" : "text.primary"}
            sx={{ m: 0 }}
          >
            {text}
            {goal && (
              <>
                <span aria-hidden="true"> / </span>
                <span className="sr-only"> out of a goal of </span>
                {goal.text}
              </>
            )}
          </Typography>
          {goal && (
            <Box component="dd" sx={{ m: 0, width: "100%" }}>
              <LinearProgress
                variant="determinate"
                value={Math.min(100, Math.max(0, goal.percentage))}
                color={goal.percentage >= 100 ? "success" : "primary"}
                aria-label={`${CALENDAR_STAT_LABELS[dataType]} goal progress`}
              />
            </Box>
          )}
          {hourly && hourly.length > 0 && (
            <Box component="dd" sx={{ m: 0, width: "100%" }}>
              <HourlySpark
                values={hourly}
                label={`${CALENDAR_STAT_LABELS[dataType]} by hour`}
              />
            </Box>
          )}
        </Stack>
      ))}
    </Stack>
  );
}

function CalendarDayStats({
  day,
  stats,
}: {
  day: Dayjs;
  stats: CalendarStatValue[];
}) {
  const dayViewEnabled = useAtomValue(featureFlagsAtom).includes(
    FEATURE_CALENDAR_DAY_VIEW,
  );
  if (!dayViewEnabled) {
    return (
      <Box sx={{ userSelect: "none", py: 0.5 }}>
        <DayStats stats={stats} />
      </Box>
    );
  }
  return (
    <ButtonBase
      component="a"
      href={`#day=${day.format("YYYY-MM-DD")}`}
      aria-label={`View stats for ${day.format("MMMM D, YYYY")}`}
      sx={{
        display: "block",
        width: "100%",
        textAlign: "start",
        userSelect: "none",
        borderRadius: 1,
        py: 0.5,
        "&:hover": { bgcolor: "action.hover" },
        "&.Mui-focusVisible": {
          outline: "2px solid",
          outlineColor: "primary.main",
        },
      }}
    >
      <DayStats stats={stats} />
    </ButtonBase>
  );
}

function CalendarDaySkeleton() {
  return (
    <Stack spacing={1} sx={{ px: 1 }} aria-hidden="true">
      <Skeleton variant="text" width="80%" />
      <Skeleton variant="text" width="60%" />
      <Skeleton variant="rounded" height={48} />
    </Stack>
  );
}

function CalendarDay({
  day,
  month,
  events,
  stats,
  onOpenActivity,
  minHeight,
  hideOutsideMonth,
  view,
  loading,
  isFirstCell,
}: {
  isFirstCell: boolean;
  day: Dayjs;
  month: Dayjs;
  events: CalendarEvent[];
  stats: CalendarStatValue[];
  onOpenActivity: (entry: ExerciseDataPoint) => void;
  minHeight: number;
  hideOutsideMonth: boolean;
  view: "week" | "month";
  loading: boolean;
}) {
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const inMonth = day.isSame(month, "month");
  if (view === "month" && !inMonth && hideOutsideMonth) {
    return (
      <TableCell
        sx={{ border: 1, borderColor: "divider", bgcolor: "background.paper" }}
      />
    );
  }
  const today = day.isSame(dayjs(), "day");
  const activityLimit = view === "week" ? 4 : 2;
  const activityCount = events.filter(({ type }) => type === "activity").length;
  const activitiesToShow = events
    .filter(
      (event): event is Extract<CalendarEvent, { type: "activity" }> =>
        event.type === "activity",
    )
    .slice(0, activityLimit);
  const hiddenActivities = events
    .filter(
      (event): event is Extract<CalendarEvent, { type: "activity" }> =>
        event.type === "activity",
    )
    .slice(activityLimit);
  let activitiesShown = 0;
  const visibleEvents: Array<
    CalendarEvent | { type: "overflow"; count: number }
  > = events.flatMap((event): CalendarEvent[] => {
    if (event.type === "sleep") return [event];
    const visible = activitiesToShow[activitiesShown] === event;
    activitiesShown += 1;
    return visible ? [event] : [];
  });
  if (activityCount > activityLimit) {
    visibleEvents.push({
      type: "overflow",
      count: activityCount - activityLimit,
    });
  }
  return (
    <TableCell
      sx={{
        verticalAlign: "top",
        p: 1,
        border: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        backgroundImage:
          view === "month" && !inMonth
            ? () => {
                const fill = alpha("#9c27b0", 0.05);
                return `linear-gradient(${fill}, ${fill})`;
              }
            : undefined,
      }}
    >
      <Box sx={{ minHeight }}>
        <Typography
          component="time"
          dateTime={day.format("YYYY-MM-DD")}
          aria-current={today ? "date" : undefined}
          sx={{
            display: "inline-block",
            mb: 1,
            px: 1,
            borderRadius: 1,
            color: today
              ? "primary.contrastText"
              : view === "week" || inMonth
                ? "text.primary"
                : "text.secondary",
            bgcolor: today ? "primary.main" : undefined,
          }}
        >
          {isFirstCell || day.date() === 1 ? day.format("MMM D") : day.date()}
        </Typography>
        {loading ? (
          <CalendarDaySkeleton />
        ) : (
          <>
            {stats.length > 0 && <CalendarDayStats day={day} stats={stats} />}
            {stats.length > 0 && events.length > 0 && (
              <Divider sx={{ my: 1 }} />
            )}
            <Stack
              component="ul"
              spacing={0.75}
              sx={{ p: 0, m: 0, listStyle: "none" }}
            >
              {visibleEvents.map((event) =>
                event.type === "overflow" ? (
                  <Box
                    key="activity-overflow"
                    component="li"
                    sx={{ p: 1, borderRadius: 1, bgcolor: "action.hover" }}
                  >
                    <button
                      type="button"
                      onClick={(clickEvent) =>
                        setMoreAnchor(clickEvent.currentTarget)
                      }
                    >
                      {event.count} more …
                    </button>
                    <Menu
                      anchorEl={moreAnchor}
                      open={Boolean(moreAnchor)}
                      onClose={() => setMoreAnchor(null)}
                    >
                      {hiddenActivities.map(({ entry }) => (
                        <MenuItem
                          key={getExerciseDataPointId(entry)}
                          onClick={() => {
                            setMoreAnchor(null);
                            onOpenActivity(entry);
                          }}
                        >
                          <ActivityEntryContent entry={entry} />
                        </MenuItem>
                      ))}
                    </Menu>
                  </Box>
                ) : event.type === "sleep" ? (
                  <SleepEntry
                    key={`sleep-${getSleepDataPointId(event.entry)}`}
                    entry={event.entry}
                  />
                ) : (
                  <ActivityEntry
                    key={`activity-${getExerciseDataPointId(event.entry)}`}
                    entry={event.entry}
                    onClick={() => onOpenActivity(event.entry)}
                  />
                ),
              )}
            </Stack>
          </>
        )}
      </Box>
    </TableCell>
  );
}

function HistoryCalendar({
  month,
  setMonth,
  view,
  viewToggle,
}: {
  month: Dayjs;
  setMonth: (month: Dayjs) => void;
  view: "week" | "month";
  viewToggle: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [activityLogId, setActivityLogId] = useState<string | null>(null);
  const [storedCalendarSettings, setCalendarPage] = useAtom(calendarPageAtom);
  const calendarSettings = calendarSettingsWithDefaults(storedCalendarSettings);
  const { stats } = calendarSettings;
  const [editingStats, setEditingStats] = useState(false);
  const [editingDisplaySettings, setEditingDisplaySettings] = useState(false);
  const days = calendarDays(month, view);
  const Navigator = view === "week" ? WeekNavigator : MonthNavigator;
  const start = days[0];
  const end = days[days.length - 1].add(1, "day");
  const {
    byDay: statsByDay,
    goals,
    queries: statQueries,
  } = useCalendarStats(stats, start, end);
  const failedStats = statQueries.filter((query) => query.isError);
  const sleeps = useQuery({
    ...buildDatapointsQuery("sleep", start, end, { timeField: "civil" }),
    enabled: calendarSettings.showSleep,
  });
  const activities = useQuery({
    ...buildDatapointsQuery("exercise", start, end, { timeField: "civil" }),
    enabled: calendarSettings.showActivities,
  });
  const eventsByDay = groupCalendarEvents(
    calendarSettings.showSleep ? (sleeps.data?.dataPoints ?? []) : [],
    calendarSettings.showActivities ? (activities.data?.dataPoints ?? []) : [],
  );
  const loading =
    (calendarSettings.showSleep && sleeps.isPending) ||
    (calendarSettings.showActivities && activities.isPending) ||
    statQueries.some((query) => query.isPending);

  function openActivity(entry: ExerciseDataPoint) {
    const logId = getExerciseDataPointId(entry);
    if (!logId) return;

    queryClient.setQueryData(buildGetExerciseQuery(logId).queryKey, entry);
    setActivityLogId(logId);
  }

  return (
    <Box sx={{ pb: 2 }}>
      <HeaderBar justifyContent="space-between">
        {viewToggle}
        <Stack direction="row" alignItems="center">
          <IconButton
            aria-label="Calendar settings"
            onClick={() => setEditingDisplaySettings(true)}
          >
            <SettingsIcon />
          </IconButton>
          <Button onClick={() => setEditingStats(true)}>
            Stats to display
          </Button>
        </Stack>
        <Stack direction="row" alignItems="center" sx={{ ml: "auto" }}>
          <Navigator
            value={{ startDay: month.startOf(view), endDay: month.endOf(view) }}
            onChange={(range) => setMonth(range.startDay)}
          />
        </Stack>
      </HeaderBar>
      {editingStats && (
        <CalendarStatsEditor
          stats={stats}
          goals={goals}
          onSave={(next) =>
            setCalendarPage((current) => ({ ...current, stats: next }))
          }
          onClose={() => setEditingStats(false)}
        />
      )}
      {editingDisplaySettings && (
        <CalendarDisplaySettings
          settings={calendarSettings}
          onSave={(next) => setCalendarPage(next)}
          onClose={() => setEditingDisplaySettings(false)}
        />
      )}
      <Box sx={{ height: 4 }}>
        {loading && <LinearProgress aria-label="Loading calendar" />}
      </Box>
      {calendarSettings.showSleep && sleeps.isError && (
        <Alert
          severity="error"
          action={<Button onClick={() => sleeps.refetch()}>Retry</Button>}
        >
          Unable to load sleeps.
        </Alert>
      )}
      {calendarSettings.showActivities && activities.isError && (
        <Alert
          severity="error"
          action={<Button onClick={() => activities.refetch()}>Retry</Button>}
        >
          Unable to load activities.
        </Alert>
      )}
      {failedStats.length > 0 && (
        <Alert
          severity="error"
          action={
            <Button
              onClick={() =>
                failedStats.forEach((query) => void query.refetch())
              }
            >
              Retry
            </Button>
          }
        >
          Unable to load some calendar stats.
        </Alert>
      )}
      <Box sx={{ overflowX: "auto", mx: 2 }}>
        <Table
          aria-label={
            view === "week"
              ? `Week of ${DateFormats.formatWeek(start)}`
              : DateFormats.formatMonth(month)
          }
          aria-busy={loading}
          sx={{ tableLayout: "fixed", minWidth: 980 }}
        >
          <TableHead>
            <TableRow>
              {days.slice(0, 7).map((day) => (
                <TableCell key={day.day()} scope="col" align="center">
                  {day.format("dddd")}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {Array.from({ length: days.length / 7 }, (_, week) => (
              <TableRow key={week}>
                {days.slice(week * 7, week * 7 + 7).map((day, index) => (
                  <CalendarDay
                    key={day.format("YYYY-MM-DD")}
                    isFirstCell={week === 0 && index === 0}
                    day={day}
                    month={month}
                    events={eventsByDay.get(day.format("YYYY-MM-DD")) ?? []}
                    stats={statsByDay.get(day.format("YYYY-MM-DD")) ?? []}
                    onOpenActivity={openActivity}
                    minHeight={view === "week" ? 400 : 150}
                    view={view}
                    loading={loading}
                    hideOutsideMonth={!calendarSettings.showOutsideMonth}
                  />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      {activityLogId && (
        <Suspense>
          <ActivityLogDetailsDialog
            logId={activityLogId}
            open
            onClose={() => setActivityLogId(null)}
          />
        </Suspense>
      )}
    </Box>
  );
}

function CalendarView() {
  const dayViewEnabled = useAtomValue(featureFlagsAtom).includes(
    FEATURE_CALENDAR_DAY_VIEW,
  );
  const settings = calendarSettingsWithDefaults(useAtomValue(calendarPageAtom));
  const [navigation, setNavigation] = useAtom(calendarNavigationAtom);
  const date = navigation ? dayjs(navigation.date) : dayjs();
  const requestedView = navigation?.view ?? settings.defaultView;
  const view =
    requestedView === "day" && !dayViewEnabled ? "month" : requestedView;
  const viewToggle = (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={view}
      aria-label="Calendar view"
      onChange={(_, next: "day" | "week" | "month" | null) => {
        if (!next) return;
        setNavigation({ view: next, date: date.format("YYYY-MM-DD") });
      }}
    >
      {dayViewEnabled && <ToggleButton value="day">Day</ToggleButton>}
      <ToggleButton value="week">Week</ToggleButton>
      <ToggleButton value="month">Month</ToggleButton>
    </ToggleButtonGroup>
  );
  if (view === "day") {
    return (
      <CalendarDayView
        day={date}
        onChange={(next) =>
          setNavigation({ view, date: next.format("YYYY-MM-DD") })
        }
        viewToggle={viewToggle}
      />
    );
  }
  return (
    <HistoryCalendar
      month={date}
      setMonth={(next) =>
        setNavigation({ view, date: next.format("YYYY-MM-DD") })
      }
      view={view}
      viewToggle={viewToggle}
    />
  );
}

export default function CalendarHistoryPage() {
  return (
    <RequireScopes scopes={[SLEEP_READONLY, ACTIVITY_AND_FITNESS_READONLY]}>
      <CalendarView />
    </RequireScopes>
  );
}
