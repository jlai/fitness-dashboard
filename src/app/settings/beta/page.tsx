"use client";

import { Breadcrumbs, Switch, Typography } from "@mui/material";
import { useAtomValue } from "jotai";

import { FEATURE_SLEEP_FLEX_GOALS } from "@/config/feature-flags";
import { withErrorToaster } from "@/components/toast";
import { featureFlags } from "@/storage/feature-flags";
import { featureFlagsAtom } from "@/storage/settings";

import { SettingsRow, SettingsTable } from "../common";

function FeatureFlagSwitch({ flag, label }: { flag: string; label: string }) {
  const flags = useAtomValue(featureFlagsAtom);
  const toggle = withErrorToaster(async (enabled: boolean) => {
    await (enabled
      ? featureFlags.setFeatureFlag(flag)
      : featureFlags.removeFeatureFlag(flag));
  }, `Failed to update ${label}`);

  return (
    <Switch
      checked={flags.includes(flag)}
      onChange={(_event, checked) => toggle(checked)}
      slotProps={{ input: { "aria-label": label } }}
    />
  );
}

function SleepFlexGoalsLocation() {
  const flags = useAtomValue(featureFlagsAtom);

  if (!flags.includes(FEATURE_SLEEP_FLEX_GOALS)) {
    return null;
  }

  return (
    <div>
      <Breadcrumbs separator="›">
        <Typography>Settings</Typography>
        <Typography>Goals</Typography>
        <Typography>Flex goals</Typography>
        <Typography>Add goal</Typography>
        <Typography>Stat: Sleep logs</Typography>
      </Breadcrumbs>
    </div>
  );
}

function BetaFeaturesIntro() {
  return (
    <SettingsRow title="Beta features">
      Beta features have not been fully tested. If you use a beta feature,
      please report any feedback (positive and negative, including if it works
      fine) on Github.
    </SettingsRow>
  );
}

export default function BetaSettingsPage() {
  return (
    <SettingsTable>
      <BetaFeaturesIntro />
      <SettingsRow
        title="Flex goals: Sleep"
        action={
          <FeatureFlagSwitch
            flag={FEATURE_SLEEP_FLEX_GOALS}
            label="Flex goals: Sleep"
          />
        }
        component="div"
      >
        <div className="space-y-2">
          <p>
            Enable setting weekly sleep goals based on qualifying criteria
            (length of sleep, bed/wake time).
          </p>
          <SleepFlexGoalsLocation />
          <p>
            Discuss{" "}
            <a
              href="https://github.com/jlai/fitness-dashboard/issues/164"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              here
            </a>
            .
          </p>
        </div>
      </SettingsRow>
    </SettingsTable>
  );
}
