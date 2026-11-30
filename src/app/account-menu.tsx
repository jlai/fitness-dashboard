"use client";

import {
  AccountCircle as AccountIcon,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  Refresh as RefreshIcon,
  NewReleases as NewsIcon,
} from "@mui/icons-material";
import {
  Badge,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
} from "@mui/material";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  usePopupState,
  bindTrigger,
  bindMenu,
} from "material-ui-popup-state/hooks";
import { useQueryClient } from "@tanstack/react-query";

import {
  authTokenRestorationPendingAtom,
  sessionRestorationPendingAtom,
  useOpenIdSignedIn,
} from "@/api/auth";
import { useSignOut } from "@/components/login/use-sign-out";
import { WHATS_NEW_LINK, WHATS_NEW_UPDATED } from "@/config";
import { whatsNewSeenAtom } from "@/storage/settings";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { unwrap } from "jotai/utils";

// Session restoration determines which settings backend holds the seen date.
const whatsNewSeenValueAtom = unwrap(
  atom((get) => {
    if (
      get(sessionRestorationPendingAtom) ||
      get(authTokenRestorationPendingAtom)
    ) {
      return null;
    }
    return get(whatsNewSeenAtom);
  }),
  () => null,
);

/** True for same-site paths like "/news" (but not protocol-relative "//host"). */
function isLocalLink(href: string) {
  return href.startsWith("/") && !href.startsWith("//");
}

function isWhatsNewUnseen(seen: string | null | undefined) {
  if (!WHATS_NEW_UPDATED || seen === null) return false;
  if (!seen) return true;
  const seenTime = Date.parse(seen);
  return Number.isNaN(seenTime) || seenTime < Date.parse(WHATS_NEW_UPDATED);
}

export default function AccountMenu() {
  const openIdSignedIn = useOpenIdSignedIn();
  const popupState = usePopupState({
    variant: "popover",
    popupId: "account-popup-menu",
  });
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const whatsNewSeen = useAtomValue(whatsNewSeenValueAtom);
  const setWhatsNewSeen = useSetAtom(whatsNewSeenAtom);
  const showBadge = isWhatsNewUnseen(whatsNewSeen);

  const pathname = usePathname();
  const localNews = isLocalLink(WHATS_NEW_LINK);
  useEffect(() => {
    if (
      localNews &&
      pathname === WHATS_NEW_LINK.split(/[?#]/)[0] &&
      showBadge &&
      WHATS_NEW_UPDATED
    ) {
      void setWhatsNewSeen(WHATS_NEW_UPDATED);
    }
  }, [localNews, pathname, showBadge, setWhatsNewSeen]);

  const handleNewsClicked = () => {
    popupState.close();
    if (!localNews && WHATS_NEW_UPDATED && showBadge) {
      void setWhatsNewSeen(WHATS_NEW_UPDATED);
    }
  };

  const handleLogoutClicked = () => {
    popupState.close();
    signOut();
  };

  const handleRefreshClicked = () => {
    queryClient.invalidateQueries();
    popupState.close();
  };

  return (
    <>
      <IconButton {...bindTrigger(popupState)} aria-label="open account menu">
        <Badge color="info" variant="dot" invisible={!showBadge}>
          <AccountIcon />
        </Badge>
      </IconButton>
      <Menu {...bindMenu(popupState)}>
        {WHATS_NEW_LINK && (
          <MenuItem
            component={Link}
            onClick={handleNewsClicked}
            href={WHATS_NEW_LINK}
            {...(localNews
              ? {}
              : { target: "_blank", rel: "noopener noreferrer" })}
          >
            <ListItemIcon>
              <Badge color="info" variant="dot" invisible={!showBadge}>
                <NewsIcon />
              </Badge>
            </ListItemIcon>
            <ListItemText>What&apos;s new</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={popupState.close}>
          <Link href="/settings" className="flex flex-row">
            <ListItemIcon>
              <SettingsIcon />
            </ListItemIcon>
            <ListItemText>Settings</ListItemText>
          </Link>
        </MenuItem>
        <MenuItem onClick={handleRefreshClicked}>
          <ListItemIcon>
            <RefreshIcon />
          </ListItemIcon>
          <ListItemText>Refresh data</ListItemText>
        </MenuItem>
        {openIdSignedIn && <Divider />}
        {openIdSignedIn && (
          <MenuItem onClick={handleLogoutClicked}>
            <ListItemIcon>
              <LogoutIcon />
            </ListItemIcon>
            <ListItemText>Sign out</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
