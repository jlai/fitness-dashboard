"use client";

import {
  Alert,
  Box,
  Button,
  Chip,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  ImageList,
  ImageListItem,
  ImageListItemBar,
  Slider,
  Stack,
  Paper,
} from "@mui/material";
import { useAtom, useAtomValue, useSetAtom, type WritableAtom } from "jotai";
import { useMemo, useState } from "react";

import { useDriveAuthEnabled } from "@/api/auth";
import { ImagePreview, ImageUpload } from "@/components/image-upload";
import {
  CUSTOM_BACKGROUND_IMAGE_ID,
  type BackgroundImage,
} from "@/config/background-images";
import {
  CUSTOM_BACKGROUND_MAX_DIMENSION,
  CUSTOM_BACKGROUND_QUALITY,
  useCustomBackgroundActions,
  useCustomBackgroundUrl,
} from "@/storage/custom-background";
import {
  backgroundColorAtom,
  backgroundImageAtom,
  backgroundImageBlurAtom,
  backgroundImageGrayscaleAtom,
  backgroundImageLightenAtom,
  backgroundImageSepiaAtom,
  backgroundTransparentCenterAtom,
} from "@/storage/settings";
import { isHexColor } from "@/utils/colors";

import {
  backgroundFilterPreviewAtom,
  useBackgroundImages,
  type BackgroundFilterKey,
} from "../../appearance";
import { SettingsRow, SettingsTable } from "../common";

const PRESET_COLORS = [
  { label: "White", value: "#ffffff" },
  { label: "Light gray", value: "#eceff1" },
  { label: "Cream", value: "#fff8e1" },
  { label: "Mint", value: "#e0f2f1" },
  { label: "Sky", value: "#e3f2fd" },
  { label: "Lavender", value: "#ede7f6" },
  { label: "Slate", value: "#37474f" },
  { label: "Navy", value: "#14213d" },
  { label: "Forest", value: "#1b3a2d" },
  { label: "Black", value: "#121212" },
];

// Same gradient as the body in globals.css (adapts to light/dark mode).
const DEFAULT_BACKGROUND =
  "linear-gradient(to bottom, transparent, rgb(var(--background-end-rgb))) rgb(var(--background-start-rgb))";

function ColorSwatch({
  label,
  color,
  selected,
  disabled,
  onSelect,
}: {
  label: string;
  /** A hex color, or undefined for the default gradient. */
  color: string | undefined;
  selected: boolean;
  disabled?: boolean;
  onSelect: (color: string | undefined) => void;
}) {
  return (
    <Box
      component="button"
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      disabled={disabled}
      onClick={() => onSelect(color)}
      sx={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        background: color ?? DEFAULT_BACKGROUND,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        border: 2,
        borderColor: selected ? "primary.main" : "divider",
        outline: selected ? "2px solid" : "none",
        outlineColor: "primary.main",
        outlineOffset: 2,
      }}
    />
  );
}

function BackgroundColorSettings() {
  const [storedColor, setColor] = useAtom(backgroundColorAtom);
  const color = isHexColor(storedColor) ? storedColor : undefined;
  const imageId = useAtomValue(backgroundImageAtom);
  const transparentCenter = useAtomValue(backgroundTransparentCenterAtom);
  // The color is only drawn behind the page content, which is see-through
  // when an image is shown with a transparent center on all pages.
  const disabled = !!imageId && transparentCenter === "all";

  return (
    <SettingsRow
      title="Background color"
      component="div"
      action={
        <Button
          onClick={() => void setColor(undefined)}
          disabled={!color || disabled}
        >
          Reset to default
        </Button>
      }
    >
      <Stack spacing={2} className="mt-2">
        <Stack direction="row" flexWrap="wrap" spacing={1}>
          <ColorSwatch
            label="Default (gray gradient)"
            color={undefined}
            selected={!color}
            disabled={disabled}
            onSelect={() => void setColor(undefined)}
          />
          {PRESET_COLORS.map((preset) => (
            <ColorSwatch
              key={preset.value}
              label={preset.label}
              color={preset.value}
              selected={color === preset.value}
              disabled={disabled}
              onSelect={(value) => void setColor(value)}
            />
          ))}
        </Stack>
        <label className="flex items-center gap-2">
          Custom color
          <input
            type="color"
            aria-label="Custom background color"
            disabled={disabled}
            value={color ?? "#ffffff"}
            onChange={(event) => {
              if (isHexColor(event.target.value)) {
                void setColor(event.target.value);
              }
            }}
          />
        </label>
        <span>
          {disabled
            ? "Unavailable while the background image shows through the page content on all pages."
            : "When a background image is selected, this color is used behind the main page content so it stays readable."}
        </span>
      </Stack>
    </SettingsRow>
  );
}

function BackgroundImageTile({
  image,
  selected,
  onSelect,
}: {
  image: BackgroundImage;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const title = image.title ?? image.id;

  return (
    <ImageListItem
      component="button"
      type="button"
      aria-label={title}
      aria-pressed={selected}
      onClick={() => onSelect(image.id)}
      sx={{
        cursor: "pointer",
        padding: 0,
        border: 3,
        borderColor: selected ? "primary.main" : "transparent",
        borderRadius: 1,
        overflow: "hidden",
        background: "none",
        color: "inherit",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.thumbnailUrl ?? image.url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        style={{ aspectRatio: "4 / 3", objectFit: "cover", width: "100%" }}
      />
      <ImageListItemBar title={title} position="below" />
    </ImageListItem>
  );
}

function NoImageTile({
  selected,
  onSelect,
}: {
  selected: boolean;
  onSelect: () => void;
}) {
  const storedColor = useAtomValue(backgroundColorAtom);
  const color = isHexColor(storedColor) ? storedColor : undefined;

  return (
    <ImageListItem
      component="button"
      type="button"
      aria-label="No background image"
      aria-pressed={selected}
      onClick={onSelect}
      sx={{
        cursor: "pointer",
        padding: 0,
        border: 3,
        borderColor: selected ? "primary.main" : "transparent",
        borderRadius: 1,
        overflow: "hidden",
        background: "none",
        color: "inherit",
      }}
    >
      <Box
        sx={{
          width: "100%",
          aspectRatio: "4 / 3",
          background: color ?? DEFAULT_BACKGROUND,
        }}
      />
      <ImageListItemBar title="No image" position="below" />
    </ImageListItem>
  );
}

function CustomImageTile({
  previewUrl,
  selected,
  onSelect,
}: {
  previewUrl?: string | null;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <ImageListItem
      component="button"
      type="button"
      aria-label="Custom image"
      aria-pressed={selected}
      onClick={onSelect}
      sx={{
        cursor: "pointer",
        padding: 0,
        border: 3,
        borderColor: selected ? "primary.main" : "transparent",
        borderRadius: 1,
        overflow: "hidden",
        background: "none",
        color: "inherit",
      }}
    >
      <ImagePreview previewUrl={previewUrl} />
      <ImageListItemBar title="Custom image" position="below" />
    </ImageListItem>
  );
}

function CustomImageUpload({
  previewUrl,
  selected,
}: {
  previewUrl?: string | null;
  selected: boolean;
}) {
  const setImageId = useSetAtom(backgroundImageAtom);
  const { upload, remove } = useCustomBackgroundActions();

  return (
    <ImageUpload
      previewUrl={previewUrl}
      helperText="Custom images are stored in Google Drive and use up to a few megabytes of your storage quota."
      maxDimension={CUSTOM_BACKGROUND_MAX_DIMENSION}
      quality={CUSTOM_BACKGROUND_QUALITY}
      onUpload={async (jpeg) => {
        await upload(jpeg);
        await setImageId(CUSTOM_BACKGROUND_IMAGE_ID);
      }}
      onRemove={async () => {
        await remove();
        if (selected) {
          await setImageId(undefined);
        }
      }}
    />
  );
}

function ImageCredit({ image }: { image: BackgroundImage }) {
  if (!image.credit) {
    return null;
  }

  return (
    <span>
      Image by{" "}
      {image.sourceUrl ? (
        <a
          href={image.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: "underline" }}
        >
          {image.credit}
        </a>
      ) : (
        image.credit
      )}
    </span>
  );
}

function TagFilter({
  tags,
  selectedTags,
  onToggle,
}: {
  tags: string[];
  selectedTags: string[];
  onToggle: (tag: string) => void;
}) {
  if (tags.length === 0) {
    return null;
  }

  return (
    <Stack
      direction="row"
      flexWrap="wrap"
      spacing={1}
      role="group"
      aria-label="Filter by tag"
    >
      {tags.map((tag) => (
        <Chip
          key={tag}
          label={tag}
          color={selectedTags.includes(tag) ? "primary" : "default"}
          onClick={() => onToggle(tag)}
        />
      ))}
    </Stack>
  );
}

function FilterSlider({
  label,
  filter,
  atom,
  max,
  unit,
  defaultValue = 0,
}: {
  label: string;
  filter: BackgroundFilterKey;
  atom: WritableAtom<
    number | undefined | Promise<number | undefined>,
    [number | undefined],
    Promise<void>
  >;
  max: number;
  unit: string;
  defaultValue?: number;
}) {
  const [stored, setStored] = useAtom(atom);
  // While dragging, the page previews the value; it is only saved on release.
  const [preview, setPreview] = useAtom(backgroundFilterPreviewAtom);
  const value = preview[filter] ?? stored ?? defaultValue;

  const setPreviewValue = (next: number | undefined) =>
    setPreview((prev) => {
      const rest = { ...prev };
      delete rest[filter];
      return next === undefined ? rest : { ...rest, [filter]: next };
    });

  return (
    <Stack direction="row" alignItems="center" spacing={2}>
      <Box sx={{ width: 100 }}>{label}</Box>
      <Slider
        aria-label={label}
        value={value}
        min={0}
        max={max}
        step={1}
        valueLabelDisplay="auto"
        onChange={(_, next) => setPreviewValue(next as number)}
        onChangeCommitted={(_, next) => {
          void setStored(
            next === defaultValue ? undefined : (next as number),
          ).finally(() => setPreviewValue(undefined));
        }}
      />
      <Box sx={{ width: 56, textAlign: "right" }}>
        {value}
        {unit}
      </Box>
    </Stack>
  );
}

function BackgroundImageFilters() {
  return (
    <Stack spacing={0}>
      <FilterSlider
        label="Blur"
        filter="blur"
        atom={backgroundImageBlurAtom}
        max={20}
        unit="px"
      />
      <FilterSlider
        label="Grayscale"
        filter="grayscale"
        atom={backgroundImageGrayscaleAtom}
        max={100}
        unit="%"
      />
      <FilterSlider
        label="Lighten"
        filter="lighten"
        atom={backgroundImageLightenAtom}
        max={100}
        unit="%"
      />
      <FilterSlider
        label="Sepia"
        filter="sepia"
        atom={backgroundImageSepiaAtom}
        max={100}
        unit="%"
      />
    </Stack>
  );
}

function TransparentCenterSettings() {
  const [value, setValue] = useAtom(backgroundTransparentCenterAtom);

  return (
    <FormControl>
      <FormLabel id="transparent-center-label">
        Use transparent center
      </FormLabel>
      <RadioGroup
        aria-labelledby="transparent-center-label"
        value={value ?? "off"}
        onChange={(event) => {
          const next = event.target.value;
          void setValue(
            next === "dashboard" || next === "all" ? next : undefined,
          );
        }}
      >
        <FormControlLabel value="off" control={<Radio />} label="No" />
        <FormControlLabel
          value="dashboard"
          control={<Radio />}
          label="On the dashboard"
        />
        <FormControlLabel
          value="all"
          control={<Radio />}
          label="On all pages"
        />
      </RadioGroup>
      {value && (
        <Alert severity="warning">
          Showing the image through the page content may make text and charts
          harder to read.
        </Alert>
      )}
    </FormControl>
  );
}

/** The tag filter is only worth showing once there are enough images to filter. */
const MIN_IMAGES_FOR_TAG_FILTER = 20;

function BackgroundImageSettings() {
  const [imageId, setImageId] = useAtom(backgroundImageAtom);
  const { data: images, isError, isLoading } = useBackgroundImages();
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const driveEnabled = useDriveAuthEnabled();
  const customSelected = imageId === CUSTOM_BACKGROUND_IMAGE_ID;
  const { data: customUrl } = useCustomBackgroundUrl(true);

  const allTags = useMemo(
    () => [...new Set((images ?? []).flatMap((image) => image.tags))].sort(),
    [images],
  );
  const visibleImages = useMemo(
    () =>
      (images ?? []).filter(
        (image) =>
          selectedTags.length === 0 ||
          selectedTags.some((tag) => image.tags.includes(tag)) ||
          image.id === imageId,
      ),
    [images, selectedTags, imageId],
  );

  const toggleTag = (tag: string) =>
    setSelectedTags((tags) =>
      tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag],
    );

  return (
    <SettingsRow title="Background image" component="div">
      <Stack spacing={2} className="mt-2">
        {isLoading && <span>Loading images…</span>}
        {isError && <span role="alert">Unable to load background images.</span>}
        {images && images.length === 0 && <span>No images available.</span>}
        {(images?.length ?? 0) >= MIN_IMAGES_FOR_TAG_FILTER && (
          <TagFilter
            tags={allTags}
            selectedTags={selectedTags}
            onToggle={toggleTag}
          />
        )}
        <ImageList cols={5} gap={8} sx={{ margin: 0 }}>
          <NoImageTile
            selected={!imageId}
            onSelect={() => void setImageId(undefined)}
          />
          {driveEnabled && (
            <CustomImageTile
              previewUrl={customUrl}
              selected={customSelected}
              onSelect={() => void setImageId(CUSTOM_BACKGROUND_IMAGE_ID)}
            />
          )}
          {visibleImages.map((image) => (
            <BackgroundImageTile
              key={image.id}
              image={image}
              selected={image.id === imageId}
              onSelect={(id) => void setImageId(id)}
            />
          ))}
        </ImageList>
        {driveEnabled && customSelected && (
          <Paper elevation={2} sx={{padding: 2}}>
            <CustomImageUpload previewUrl={customUrl} selected={customSelected} />
          </Paper>
        )}
        {imageId && <TransparentCenterSettings />}
        {imageId && <BackgroundImageFilters />}
        {images
          ?.filter((image) => image.id === imageId && image.credit)
          .map((image) => (
            <ImageCredit key={image.id} image={image} />
          ))}
      </Stack>
    </SettingsRow>
  );
}

export default function AppearanceSettingsPage() {
  return (
    <>
      <SettingsTable>
        <BackgroundColorSettings />
      </SettingsTable>
      <SettingsTable>
        <BackgroundImageSettings />
      </SettingsTable>
    </>
  );
}
