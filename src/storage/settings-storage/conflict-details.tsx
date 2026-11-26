"use client";

import { ArrowDropDown } from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

import type { SettingsDiffRow, SettingsKeyDiff } from "./diff-settings";
import { settingsStorageKeyLabel } from "./reconcile-on-drive-enable";
import type { SettingsStorageKey } from "./keys";

function ValueCell({ value }: { value: string | null }) {
  return (
    <TableCell sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>
      {value === null ? <em>(not set)</em> : value}
    </TableCell>
  );
}

function DiffRow({ row }: { row: SettingsDiffRow }) {
  return (
    <TableRow>
      <TableCell sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>
        {row.path}
      </TableCell>
      <ValueCell value={row.memory} />
      <ValueCell value={row.drive} />
    </TableRow>
  );
}

function KeyDiffTable({ diff }: { diff: SettingsKeyDiff<SettingsStorageKey> }) {
  return (
    <>
      <Typography variant="subtitle2" sx={{ mt: 1 }}>
        {settingsStorageKeyLabel(diff.key)}
      </Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>This browser</TableCell>
            <TableCell>Google Drive</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {diff.rows.map((row) => (
            <DiffRow key={row.path} row={row} />
          ))}
        </TableBody>
      </Table>
    </>
  );
}

/** Collapsed-by-default list of what differs between browser and Drive settings. */
export function ConflictDetails({
  diffs,
}: {
  diffs: SettingsKeyDiff<SettingsStorageKey>[];
}) {
  return (
    <Accordion defaultExpanded={false} disableGutters sx={{ mt: 2 }}>
      <AccordionSummary expandIcon={<ArrowDropDown />}>
        <Typography>View details</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ maxHeight: 320, overflow: "auto" }}>
        {diffs.map((diff) => (
          <KeyDiffTable key={diff.key} diff={diff} />
        ))}
      </AccordionDetails>
    </Accordion>
  );
}
