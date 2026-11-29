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
import { useEffect, useState } from "react";
import {
  usePopupState,
  bindTrigger,
  bindMenu,
} from "material-ui-popup-state/hooks";
import { useQueryClient } from "@tanstack/react-query";

import { useOpenIdSignedIn } from "@/api/auth";
import { useSignOut } from "@/components/login/use-sign-out";
import { WHATS_NEW_LINK, WHATS_NEW_UPDATED } from "@/config";
import { whatsNewSeenAtom } from "@/storage/settings";
import { useAtomValue, useSetAtom } from "jotai";
import { unwrap } from "jotai/utils";

// null while settings are loading (so the badge doesn't flash), undefined if never seen
const whatsNewSeenValueAtom = unwrap(whatsNewSeenAtom, () => null);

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

  const [openedWithBadge, setOpenedWithBadge] = useState(false);

  const trigger = bindTrigger(popupState);
  const handleTriggerClicked = (event: React.MouseEvent<HTMLElement>) => {
    trigger.onClick(event);
    if (showBadge) setOpenedWithBadge(true);
  };

  // Keep the badge visible while the menu is open (so it shows on "What's new"),
  // then record the WHATS_NEW_UPDATED value seen (not the current time) on close.
  useEffect(() => {
    if (!popupState.isOpen && openedWithBadge) {
      setOpenedWithBadge(false);
      if (WHATS_NEW_UPDATED) void setWhatsNewSeen(WHATS_NEW_UPDATED);
    }
  }, [popupState.isOpen, openedWithBadge, setWhatsNewSeen]);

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
      <IconButton
        {...trigger}
        onClick={handleTriggerClicked}
        aria-label="open account menu"
      >
        <Badge color="info" variant="dot" invisible={!showBadge}>
          <AccountIcon />
        </Badge>
      </IconButton>
      <Menu {...bindMenu(popupState)}>
        {WHATS_NEW_LINK && (
          <MenuItem onClick={popupState.close}>
            <Link
              href={WHATS_NEW_LINK}
              {...(isLocalLink(WHATS_NEW_LINK)
                ? {}
                : { target: "_blank", rel: "noopener noreferrer" })}
              className="flex flex-row"
            >
              <ListItemIcon>
                <Badge color="info" variant="dot" invisible={!showBadge}>
                  <NewsIcon />
                </Badge>
              </ListItemIcon>
              <ListItemText>What&apos;s new</ListItemText>
            </Link>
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
