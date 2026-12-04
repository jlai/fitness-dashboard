import { StepsIntradayChart } from "@/components/charts/activity-intraday";
import {
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Tab,
  Typography,
} from "@mui/material";
import { TabContext, TabList, TabPanel } from "@mui/lab";
import { Suspense } from "react";
import { useAtomValue } from "jotai";
import { sumBy } from "es-toolkit";

import { FormRows } from "@/components/forms/form-row";
import { getGoalsAtom } from "@/storage/goals";

import { RenderDialogContentProps } from "../tile-with-dialog";
import { useSelectedDay } from "../../state";
import { useTileSetting } from "../tile";

import {
  DailyGoalSummary,
  GoalSettings,
  useDayAndWeekSummary,
  WeeklyGoalSummary,
} from "./goals";

interface StepsTileSettings {
  defaultTab: string;
  interval: "15min" | "hour";
  trim: boolean;
}

export default function StepsDialogContent(props: RenderDialogContentProps) {
  const [currentTab, setCurrentTab] = useTileSetting<
    StepsTileSettings,
    "defaultTab"
  >("defaultTab", "overview");

  return (
    <>
      <DialogTitle align="center">Steps</DialogTitle>
      <DialogContent>
        <TabContext value={currentTab}>
          <TabList onChange={(event, value) => setCurrentTab(value)}>
            <Tab label="Overview" value="overview" />
            <Tab label="Detailed" value="intraday" />
            <Tab label="Settings" value="settings" />
          </TabList>
          <TabPanel value="overview">
            <Suspense>
              <Overview />
            </Suspense>
          </TabPanel>
          <TabPanel value="intraday">
            <Suspense>
              <StepsIntraday />
            </Suspense>
          </TabPanel>
          <TabPanel value="settings">
            <Suspense>
              <Settings />
            </Suspense>
          </TabPanel>
        </TabContext>
      </DialogContent>
      <DialogActions>{props.closeButton}</DialogActions>
    </>
  );
}

function Overview() {
  const { dayValue: currentTotal, weekData } = useDayAndWeekSummary("steps");
  const dailyGoal = useAtomValue(getGoalsAtom("steps", "daily"));
  const weeklyGoal = useAtomValue(getGoalsAtom("steps", "weekly"));

  const weeklySteps = sumBy(weekData, (entry) => Number(entry.value));

  return (
    <Stack direction="row" justifyContent="center">
      <DailyGoalSummary
        currentTotal={currentTotal}
        dailyGoal={dailyGoal?.value}
        unit="steps"
      />
      <WeeklyGoalSummary
        currentTotal={weeklySteps}
        weeklyGoal={weeklyGoal?.value}
        unit="steps"
      />
    </Stack>
  );
}

function StepsIntraday() {
  const day = useSelectedDay();
  const [interval, setInterval] = useTileSetting<StepsTileSettings, "interval">(
    "interval",
    "hour",
  );
  const [trim, setTrim] = useTileSetting<StepsTileSettings, "trim">(
    "trim",
    false,
  );

  return (
    <StepsIntradayChart
      day={day}
      interval={interval}
      setInterval={setInterval}
      trim={trim}
      setTrim={setTrim}
    />
  );
}

function Settings() {
  return (
    <>
      <Typography variant="h6">Goals</Typography>
      <Typography variant="body1">
        Set daily and weekly goals. Weekly goals are only shown in the Overview
        tab here.
      </Typography>

      <FormRows mt={4}>
        <GoalSettings
          metric="steps"
          period="daily"
          label="Daily step goal"
          unit="steps"
        />
        <GoalSettings
          metric="steps"
          period="weekly"
          label="Weekly step goal"
          unit="steps"
        />
      </FormRows>
    </>
  );
}
