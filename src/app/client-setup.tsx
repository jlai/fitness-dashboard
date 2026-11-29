"use client";

import React, { useMemo } from "react";
import { ThemeProvider } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { ConfirmProvider } from "material-ui-confirm";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { useHydrateAtoms } from "jotai/utils";
import { Toaster } from "mui-sonner";
import { getDefaultStore, useAtom, Provider as JotaiProvider } from "jotai";
import { queryClientAtom } from "jotai-tanstack-query";

import { syncAuthTokenEffect } from "@/api/auth";
import { GoogleOpenIdAutomaticSignIn } from "@/api/google-openid-automatic-sign-in";
import {
  redirectOnAccountNotLinkedEffect,
  warnOnRateLimitExceededEffect,
} from "@/api/request";
import { FitbitMigrationLoginRedirect } from "@/components/login/fitbit-migration-login-redirect";
import { GoogleIdentityProvider } from "@/components/login/google-identity";
import { GOOGLE_OAUTH_CLIENT_ID, loadGoogleClientId } from "@/config";
import "@/config/zod";
import { analyticsPingEffect } from "@/storage/analytics";
import { featureFlags } from "@/storage/feature-flags";
import {
  dateFormatAtomEffect,
  numberFormatAtomEffect,
} from "@/storage/settings";

import { AppearanceEffect, useAppearanceColor } from "./appearance";
import { buildTheme } from "./theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      gcTime: 24 * 60 * 60 * 1000,
    },
  },
});

function Setup({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    window.fitnessDashboardFeatureFlags = featureFlags;
    return () => {
      delete window.fitnessDashboardFeatureFlags;
    };
  }, []);
  useHydrateAtoms([[queryClientAtom, queryClient]]);
  useAtom(syncAuthTokenEffect);
  useAtom(analyticsPingEffect);
  useAtom(warnOnRateLimitExceededEffect);
  useAtom(redirectOnAccountNotLinkedEffect);
  useAtom(numberFormatAtomEffect);
  useAtom(dateFormatAtomEffect);

  return (
    <React.Fragment key={`key-{pageRefreshKey}`}>
      <GoogleOpenIdAutomaticSignIn />
      <FitbitMigrationLoginRedirect />
      <AppearanceEffect />
      {children}
    </React.Fragment>
  );
}

export default function ClientSideSetup({
  children,
  nonce,
}: {
  children: React.ReactNode;
  nonce?: string;
}) {
  const { mode } = useAppearanceColor();
  const theme = useMemo(() => buildTheme(mode), [mode]);
  // Keep the document nonce from the first paint. Client navigations can
  // receive a new x-nonce on RSC requests, but the document CSP does not change.
  const documentNonce = React.useRef(nonce).current;
  const config = useQuery(
    {
      queryKey: ["googleClientId"],
      queryFn: loadGoogleClientId,
      initialData: GOOGLE_OAUTH_CLIENT_ID || undefined,
      staleTime: Infinity,
    },
    queryClient,
  );

  if (config.isError) {
    return (
      <div role="alert">
        Unable to load sign-in configuration.{" "}
        <button onClick={() => void config.refetch()}>Retry</button>
      </div>
    );
  }
  if (!config.data) {
    return <div role="status">Loading sign-in configuration…</div>;
  }

  return (
    <GoogleIdentityProvider clientId={config.data} nonce={documentNonce}>
      <ThemeProvider theme={theme}>
        <JotaiProvider store={getDefaultStore()}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <QueryClientProvider client={queryClient}>
              <ConfirmProvider>
                <Setup>{children}</Setup>
                <Toaster />
              </ConfirmProvider>
            </QueryClientProvider>
          </LocalizationProvider>
        </JotaiProvider>
      </ThemeProvider>
    </GoogleIdentityProvider>
  );
}
