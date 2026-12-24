"use client";

import { AppBar, Container, Chip, Link } from "@mui/material";
import { Poppins } from "next/font/google";
import React from "react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import {
  Restaurant as FoodIcon,
  Dashboard as DashboardIcon,
  Info as AboutIcon,
  Timeline as HistoryIcon,
} from "@mui/icons-material";

export const poppins = Poppins({ weight: "400", subsets: ["latin"] });

import {
  HOST_WEBSITE_LINK,
  HOST_WEBSITE_NAME,
  SITE_NOTICE_HTML,
  WEBSITE_NAME,
} from "@/config";
import { SurveyButton } from "@/components/survey";

import AccountMenu from "./account-menu";
import { SiteNotice } from "./site-notice";
import UnsavedSettingsSyncButton from "./unsaved-settings-sync-button";

function NavLink({
  href,
  icon,
  children,
  label,
}: {
  href: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  label?: string;
}) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <Link
      className="menu-link flex flex-col gap-x-2 items-center justify-items-center"
      component={NextLink}
      href={href}
      underline="none"
      aria-label={
        label ?? (typeof children === "string" ? children : undefined)
      }
      aria-current={active ? "page" : undefined}
    >
      {icon && <div className="md:hidden">{icon}</div>}
      <div className="hidden md:inline">{children}</div>
    </Link>
  );
}

function SiteBranding({ className = "" }: { className: string }) {
  return (
    <div className={`hidden md:flex flex-row items-center ${className}`}>
      <div>
        <div className={`${poppins.className} text-3xl`}>{WEBSITE_NAME}</div>
        <div className={`${poppins.className} text-sm text-end`}>
          hosted by{" "}
          {HOST_WEBSITE_LINK ? (
            <a
              href={HOST_WEBSITE_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {HOST_WEBSITE_NAME}
            </a>
          ) : (
            HOST_WEBSITE_NAME
          )}
        </div>
      </div>
    </div>
  );
}

export default function Header() {
  return (
    <>
      <AppBar
        position="static"
        sx={{
          boxShadow: 0,
          // Follows the MUI color mode (which may differ from the OS setting)
          bgcolor: (theme) =>
            theme.palette.mode === "dark" ? "#121212" : "#fcfcff",
          color: (theme) =>
            theme.palette.mode === "dark" ? "inherit" : "rgb(107 114 128)",
          paddingBlock: 2,
        }}
        className="app-header"
      >
        <Container maxWidth="lg">
          <div className="flex flex-row items-center gap-x-2">
            <SiteBranding className="flex-1" />
            <div className="flex flex-row flex-1 items-center md:gap-x-2 md:mx-4">
              <NavLink href="/" icon={<DashboardIcon />}>
                Dashboard
              </NavLink>
              <NavLink href="/nutrition" icon={<FoodIcon />}>
                Food
              </NavLink>
              <NavLink href="/history" icon={<HistoryIcon />}>
                History
              </NavLink>
            </div>
            <div className="flex flex-row items-center gap-x-2 md:mx-4">
              <SurveyButton />
              <NavLink href="/about" icon={<AboutIcon />}>
                About
              </NavLink>
              <UnsavedSettingsSyncButton />
              <AccountMenu />
            </div>
          </div>
        </Container>
      </AppBar>
      {SITE_NOTICE_HTML && <SiteNotice />}
    </>
  );
}
