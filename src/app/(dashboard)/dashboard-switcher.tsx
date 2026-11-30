import { useAtomValue, useSetAtom } from "jotai";
import { ArrowDropDown } from "@mui/icons-material";
import {
  Button,
  ButtonGroup,
  Menu,
  MenuItem,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  bindMenu,
  bindTrigger,
  usePopupState,
} from "material-ui-popup-state/hooks";

import ManageDashboards from "./manage-dashboards";
import {
  activeDashboardAtom,
  dashboardDataValueAtom,
  MAX_DASHBOARDS,
  selectedDashboardIdAtom,
  type Dashboard,
} from "@/storage/tiles";

function MobileDashboardSwitcher({
  dashboards,
  active,
}: {
  dashboards: Dashboard[];
  active: Dashboard;
}) {
  const select = useSetAtom(selectedDashboardIdAtom);
  const popup = usePopupState({
    variant: "popover",
    popupId: "dashboard-menu",
  });

  return (
    <>
      <Button
        {...bindTrigger(popup)}
        endIcon={<ArrowDropDown />}
        sx={{ textTransform: "none", borderRadius: 4 }}
        aria-label={`Switch dashboard, current dashboard: ${active.name}`}
      >
        {active.name}
      </Button>
      <Menu {...bindMenu(popup)}>
        {dashboards.map(({ id, name }) => (
          <MenuItem
            key={id}
            selected={active.id === id}
            onClick={() => {
              select(id);
              popup.close();
            }}
          >
            {name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export default function DashboardControls({ editing }: { editing: boolean }) {
  const data = useAtomValue(dashboardDataValueAtom);
  const active = useAtomValue(activeDashboardAtom);
  const select = useSetAtom(selectedDashboardIdAtom);
  const small = useMediaQuery(useTheme().breakpoints.down("sm"));
  if (!data || !active || (!editing && data.dashboards.length < 2)) return null;

  const manage = editing && (
    <ManageDashboards
      key={active.id}
      dashboard={active}
      canAdd={data.dashboards.length < MAX_DASHBOARDS}
    />
  );
  if (small) {
    return (
      <>
        {data.dashboards.length > 1 && (
          <MobileDashboardSwitcher
            dashboards={data.dashboards}
            active={active}
          />
        )}
        {manage}
      </>
    );
  }
  return (
    <ButtonGroup
      aria-label="Switch dashboard"
      size="large"
      sx={(theme) => ({
        borderRadius: 4,
        "--switcher-color": "rgb(107, 114, 128)",
        "--switcher-contrast": "#fff",
        ...theme.applyStyles("dark", {
          // Lighter gray for contrast against dark backgrounds
          "--switcher-color": "rgb(156, 163, 175)",
          "--switcher-contrast": "rgb(17, 24, 39)",
        }),
        "& > button": {
          textTransform: "none",
          color: "var(--switcher-color)",
          borderColor: "var(--switcher-color)",
        },
        "& > button:hover": {
          borderColor: "var(--switcher-color)",
          backgroundColor:
            "color-mix(in srgb, var(--switcher-color) 12%, transparent)",
        },
        "& > button.MuiButton-contained": {
          color: "var(--switcher-contrast)",
          backgroundColor: "var(--switcher-color)",
        },
        "& > button.MuiButton-contained:hover": {
          backgroundColor: "var(--switcher-color)",
          filter: "brightness(0.92)",
        },
        "& > button:first-of-type": {
          borderStartStartRadius: "inherit",
          borderEndStartRadius: "inherit",
        },
        "& > button:last-of-type": {
          borderStartEndRadius: "inherit",
          borderEndEndRadius: "inherit",
        },
      })}
    >
      {data.dashboards.map(({ id, name }) => (
        <Button
          key={id}
          aria-pressed={active.id === id}
          variant={active.id === id ? "contained" : "outlined"}
          onClick={() => select(id)}
        >
          {name}
        </Button>
      ))}
      {manage}
    </ButtonGroup>
  );
}
