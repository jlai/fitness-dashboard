import { Box } from "@mui/material";
import { scaleBand, scaleLinear } from "@visx/scale";
import { Bar } from "@visx/shape";

const WIDTH = 120;
const HEIGHT = 22;

export function HourlySpark({
  values,
  label,
}: {
  values: number[];
  label: string;
}) {
  const hours = values.map((_, index) => index);
  const x = scaleBand({ domain: hours, range: [0, WIDTH], padding: 0.18 });
  const y = scaleLinear({
    domain: [0, Math.max(1, ...values)],
    range: [HEIGHT, 0],
  });
  return (
    <Box
      component="svg"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      sx={{
        display: "block",
        width: "100%",
        height: HEIGHT,
        color: "#02b2af",
        bgcolor: "action.hover",
      }}
    >
      {hours.map((hour) => (
        <Bar
          key={hour}
          x={x(hour)}
          y={y(values[hour])}
          width={x.bandwidth()}
          height={HEIGHT - y(values[hour])}
          fill="currentColor"
        />
      ))}
    </Box>
  );
}
