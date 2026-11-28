import { act, render } from "@testing-library/react";
import { getDefaultStore } from "jotai";

import { GoogleOpenIdAutomaticSignIn } from "@/api/google-openid-automatic-sign-in";
import {
  getGoogleIdTokenCallback,
  resetGoogleIdentityState,
} from "@/api/google-identity";
import { createSession, sessionRestorationPendingAtom } from "@/api/auth";

jest.mock("@/api/auth", () => ({
  sessionRestorationPendingAtom: jest.requireActual("jotai").atom(false),
  createSession: jest.fn().mockResolvedValue(undefined),
  getStayLoggedInMinutes: jest.fn(() => 1440),
  hasPersistedEncryptedHealthToken: () =>
    Boolean(localStorage.getItem("auth:encrypted-health-token")),
  useOpenIdSignedIn: () => false,
}));

jest.mock("@/components/login/google-identity", () => ({
  GoogleOneTap: ({ disabled }: { disabled?: boolean }) => {
    mockOneTapDisabled(disabled);
    return null;
  },
}));

const mockOneTapDisabled = jest.fn();

describe("GoogleOpenIdAutomaticSignIn", () => {
  beforeEach(() => {
    localStorage.clear();
    resetGoogleIdentityState();
    jest.clearAllMocks();
    getDefaultStore().set(sessionRestorationPendingAtom, false);
  });

  it("disables One Tap while the session is being restored", () => {
    getDefaultStore().set(sessionRestorationPendingAtom, true);
    render(<GoogleOpenIdAutomaticSignIn />);

    expect(mockOneTapDisabled).toHaveBeenLastCalledWith(true);
  });

  it("starts a session-bound login without a saved health token", async () => {
    render(<GoogleOpenIdAutomaticSignIn />);

    await act(async () => {
      getGoogleIdTokenCallback()?.({
        credential: "id-token",
        select_by: "user",
      });
    });

    expect(createSession).toHaveBeenCalledWith("id-token", undefined);
  });

  it("uses the saved duration for a returning user", async () => {
    localStorage.setItem("auth:encrypted-health-token", "encrypted-token");
    render(<GoogleOpenIdAutomaticSignIn />);

    await act(async () => {
      getGoogleIdTokenCallback()?.({
        credential: "id-token",
        select_by: "user",
      });
    });

    expect(createSession).toHaveBeenCalledWith("id-token", 1440);
  });
});
