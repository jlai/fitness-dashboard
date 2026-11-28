"use client";

import DeleteIcon from "@mui/icons-material/Delete";
import UploadIcon from "@mui/icons-material/Upload";
import { Image as ImageIcon } from "@material-symbols-svg/react/icons/image";
import {
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import { useRef, useState, type ChangeEvent } from "react";

import { resizeImageToJpeg } from "@/utils/image-resize";

import { runWithErrorToaster } from "./toast";

const ALLOWED_TYPES = ["image/png", "image/jpeg"];
const ALLOWED_EXTENSION = /\.(png|jpe?g)$/i;

export function isAllowedImageFile(file: { name: string; type: string }) {
  return ALLOWED_TYPES.includes(file.type) && ALLOWED_EXTENSION.test(file.name);
}

function LoadingOverlay() {
  return (
    <Box
      role="status"
      aria-label="Uploading"
      sx={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "rgba(0, 0, 0, 0.4)",
      }}
    >
      <CircularProgress size={32} />
    </Box>
  );
}

/** 4:3 preview box; shows a centered upload icon when there is no image. */
export function ImagePreview({
  previewUrl,
  loading,
}: {
  previewUrl?: string | null;
  loading?: boolean;
}) {
  return (
    <Box
      sx={{
        width: "100%",
        aspectRatio: "4 / 3",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "action.hover",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt=""
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <ImageIcon fontSize="large" color="action" />
      )}
      {loading && <LoadingOverlay />}
    </Box>
  );
}

/**
 * Upload a single png/jpg. The image is converted client-side to a JPEG
 * (limited to `maxDimension` pixels per side) before `onUpload` is called.
 */
export function ImageUpload({
  previewUrl,
  maxDimension,
  quality,
  onUpload,
  onRemove,
  disabled,
  helperText,
}: {
  previewUrl?: string | null;
  maxDimension: number;
  quality: number;
  onUpload: (jpeg: Blob) => Promise<void>;
  onRemove?: () => Promise<void>;
  disabled?: boolean;
  helperText?: string;
}) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = async (func: () => Promise<void>, errorText: string) => {
    setBusy(true);
    try {
      await runWithErrorToaster(func, errorText);
    } catch {
      // Already reported by the toaster.
    } finally {
      setBusy(false);
    }
  };

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    await run(async () => {
      if (!isAllowedImageFile(file)) {
        throw new Error("Only PNG and JPG images are supported.");
      }
      await onUpload(await resizeImageToJpeg(file, { maxDimension, quality }));
    }, "Unable to upload image");
  };

  return (
    <Stack spacing={1} alignItems="flex-start">
      {previewUrl ? (
        <Box sx={{ width: "100%", maxWidth: 160 }}>
          <ImagePreview previewUrl={previewUrl} loading={busy} />
        </Box>
      ) : (
        <Box
          component="button"
          type="button"
          aria-label="Choose image to upload"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          sx={{
            width: "100%",
            maxWidth: 160,
            p: 0,
            border: 0,
            background: "none",
            cursor: disabled || busy ? "default" : "pointer",
          }}
        >
          <ImagePreview loading={busy} />
        </Box>
      )}
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        flexWrap="wrap"
        useFlexGap
      >
        <Button
          component="label"
          variant="outlined"
          startIcon={busy ? <CircularProgress size={16} /> : <UploadIcon />}
          disabled={disabled || busy}
        >
          {previewUrl ? "Replace image" : "Upload image"}
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            hidden
            onChange={(e) => void handleChange(e)}
          />
        </Button>
        {onRemove && previewUrl && (
          <Button
            startIcon={<DeleteIcon />}
            disabled={disabled || busy}
            onClick={() => void run(onRemove, "Unable to remove image")}
          >
            Delete
          </Button>
        )}
      </Stack>
      {helperText && (
        <Typography variant="body2" color="text.secondary">
          {helperText}
        </Typography>
      )}
    </Stack>
  );
}
