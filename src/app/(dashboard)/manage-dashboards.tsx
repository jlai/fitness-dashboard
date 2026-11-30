import { useState } from "react";
import { useSetAtom } from "jotai";
import { Add, ArrowDropDown, DeleteForever, Edit } from "@mui/icons-material";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
} from "@mui/material";
import {
  bindMenu,
  bindTrigger,
  usePopupState,
} from "material-ui-popup-state/hooks";
import { useConfirm } from "material-ui-confirm";

import { withErrorToaster } from "@/components/toast";
import {
  addDashboardAtom,
  removeDashboardAtom,
  renameDashboardAtom,
  type Dashboard,
} from "@/storage/tiles";

function DashboardNameDialog({
  title,
  initialName,
  submitLabel,
  onSubmit,
  close,
}: {
  title: string;
  initialName: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  close: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const reserved = name.trim() === "Main";
  return (
    <Dialog open onClose={close} aria-labelledby="dashboard-name-title">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (saving || !name.trim() || reserved) return;
          setSaving(true);
          try {
            await onSubmit(name);
            close();
          } catch (cause) {
            setError(
              cause instanceof Error ? cause.message : "Failed to save.",
            );
            setSaving(false);
          }
        }}
      >
        <DialogTitle id="dashboard-name-title">{title}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Dashboard name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            error={reserved || !!error}
            helperText={
              reserved ? "Main is reserved for the main dashboard." : error
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={saving || !name.trim() || reserved}
          >
            {submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default function ManageDashboards({
  dashboard,
  canAdd,
}: {
  dashboard: Dashboard;
  canAdd: boolean;
}) {
  const popup = usePopupState({
    variant: "popover",
    popupId: "manage-dashboards-menu",
  });
  const add = useSetAtom(addDashboardAtom);
  const remove = useSetAtom(removeDashboardAtom);
  const confirm = useConfirm();
  const rename = useSetAtom(renameDashboardAtom);
  const [renaming, setRenaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const isMain = dashboard.id === "main";
  const confirmRemoval = withErrorToaster(async () => {
    popup.close();
    const { confirmed } = await confirm({
      title: `Remove “${dashboard.name}”?`,
      description: "This removes the dashboard and its tile layout.",
      confirmationText: "Remove",
      confirmationButtonProps: { color: "error", variant: "contained" },
    });
    if (confirmed) {
      setBusy(true);
      try {
        await remove(dashboard.id);
      } finally {
        setBusy(false);
      }
    }
  }, "Failed to remove dashboard");
  return (
    <>
      <Button
        {...bindTrigger(popup)}
        aria-label="Manage dashboards"
        title="Manage dashboards"
        sx={{ px: 0.5, minWidth: 36 }}
        disabled={busy}
      >
        <ArrowDropDown />
      </Button>
      <Menu {...bindMenu(popup)}>
        <MenuItem
          disabled={!canAdd}
          onClick={() => {
            popup.close();
            setAdding(true);
          }}
        >
          <ListItemIcon>
            <Add fontSize="small" />
          </ListItemIcon>
          <ListItemText>Add dashboard</ListItemText>
        </MenuItem>
        <MenuItem
          disabled={isMain}
          onClick={() => {
            popup.close();
            setRenaming(true);
          }}
        >
          <ListItemIcon>
            <Edit fontSize="small" />
          </ListItemIcon>
          <ListItemText>Rename dashboard</ListItemText>
        </MenuItem>
        <MenuItem disabled={isMain} onClick={confirmRemoval}>
          <ListItemIcon>
            <DeleteForever fontSize="small" />
          </ListItemIcon>
          <ListItemText>Delete dashboard</ListItemText>
        </MenuItem>
      </Menu>
      {adding && (
        <DashboardNameDialog
          title="Add dashboard"
          initialName=""
          submitLabel="Add"
          onSubmit={add}
          close={() => setAdding(false)}
        />
      )}
      {renaming && (
        <DashboardNameDialog
          title="Rename dashboard"
          initialName={dashboard.name}
          submitLabel="Save"
          onSubmit={(name) => rename(dashboard.id, name)}
          close={() => setRenaming(false)}
        />
      )}
    </>
  );
}
