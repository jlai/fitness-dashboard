"use client";

import { Box, Paper, Tab, Tabs } from "@mui/material";
import Link from "next/link";
import { DirectionsRun as ActivitiesIcon } from "@material-symbols-svg/react/icons/directions-run";
import { SingleBed as SleepIcon } from "@material-symbols-svg/react/icons/single-bed";
import { BarChart as GraphsIcon } from "@material-symbols-svg/react/icons/bar-chart";
import { MonitorWeight as WeightIcon } from "@material-symbols-svg/react/icons/monitor-weight";
import { CalendarMonth as CalendarIcon } from "@material-symbols-svg/react/icons/calendar-month";
import { usePathname } from "next/navigation";

import RequireLogin from "@/components/require-login";

export default function HistoryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname().split("/")[2] ?? "graphs";

  return (
    <RequireLogin>
      <Paper>
        <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs variant="scrollable" aria-label="history tabs" value={pathname}>
            <Tab
              component={Link}
              href="/history"
              value="graphs"
              label="Graphs"
              icon={<GraphsIcon />}
              iconPosition="start"
            />
            <Tab
              component={Link}
              href="/history/calendar"
              value="calendar"
              label="Calendar"
              icon={<CalendarIcon />}
              iconPosition="start"
            />
            <Tab
              component={Link}
              href="/history/activities"
              value="activities"
              label="Activities"
              icon={<ActivitiesIcon />}
              iconPosition="start"
            />
            <Tab
              component={Link}
              href="/history/sleep"
              value="sleep"
              label="Sleep"
              icon={<SleepIcon />}
              iconPosition="start"
            />
            <Tab
              component={Link}
              href="/history/weight"
              value="weight"
              label="Weight"
              icon={<WeightIcon />}
              iconPosition="start"
            />
          </Tabs>
        </Box>
        {children}
      </Paper>
    </RequireLogin>
  );
}
