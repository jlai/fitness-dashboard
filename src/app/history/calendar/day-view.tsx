import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import { Dayjs } from "dayjs";
import { useState } from "react";

import { DayNavigator } from "@/components/calendar/period-navigator";
import {
  DistanceIntradayChart,
  StepsIntradayChart,
} from "@/components/charts/activity-intraday";
import { HeaderBar } from "@/components/layout/rows";

export function CalendarDayView({
  day,
  onChange,
  onBack,
}: {
  day: Dayjs;
  onChange: (day: Dayjs) => void;
  onBack: () => void;
}) {
  const [interval, setInterval] = useState<"15min" | "hour">("hour");
  const [trim, setTrim] = useState(false);

  return (
    <Box sx={{ pb: 2 }}>
      <HeaderBar justifyContent="space-between" flexWrap="wrap">
        <Button onClick={onBack}>Back to calendar</Button>
        <DayNavigator
          value={{ startDay: day, endDay: day }}
          onChange={({ startDay }) => onChange(startDay)}
        />
      </HeaderBar>
      <Stack spacing={2} sx={{ mx: 2 }}>
        <Paper
          component="section"
          variant="outlined"
          sx={{ p: 2, minWidth: 0 }}
        >
          <Typography variant="h6" component="h2">
            Steps
          </Typography>
          <StepsIntradayChart
            day={day}
            interval={interval}
            setInterval={setInterval}
            trim={trim}
            setTrim={setTrim}
          />
        </Paper>
        <Paper
          component="section"
          variant="outlined"
          sx={{ p: 2, minWidth: 0 }}
        >
          <Typography variant="h6" component="h2">
            Distance
          </Typography>
          <DistanceIntradayChart day={day} />
        </Paper>
      </Stack>
    </Box>
  );
}
