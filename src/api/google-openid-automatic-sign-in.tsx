"use client";

import { useAtomValue } from "jotai";
import { useLayoutEffect } from "react";
import { toast } from "mui-sonner";

import { GoogleOneTap } from "@/components/login/google-identity";

import { logError } from "@/utils/log-error";

import {
  createSession,
  getStayLoggedInMinutes,
  hasPersistedEncryptedHealthToken,
  sessionRestorationPendingAtom,
  useOpenIdSignedIn,
} from "./auth";
import { setGoogleIdTokenCallback } from "./google-identity";

/** Initialize Google One Tap once on page load. */
export function GoogleOpenIdAutomaticSignIn() {
  const alreadySignedIn = useOpenIdSignedIn();
  const sessionRestorationPending = useAtomValue(sessionRestorationPendingAtom);

  useLayoutEffect(() => {
    setGoogleIdTokenCallback((response) => {
      if (!response.credential) {
        toast.error("Unable to reach Google to sign in");
        return;
      }

      void createSession(
        response.credential,
        hasPersistedEncryptedHealthToken()
          ? getStayLoggedInMinutes()
          : undefined,
      ).catch((error) => {
        logError("error creating session", error);
        toast.error("Unable to reach Google to sign in");
      });
    });
  }, []);

  // Don't prompt (FedCM) until we know whether a valid session already exists.
  return (
    <GoogleOneTap disabled={alreadySignedIn || sessionRestorationPending} />
  );
}
