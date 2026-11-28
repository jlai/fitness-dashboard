export interface ResizeOptions {
  /** Maximum width or height in pixels. Images are never upscaled. */
  maxDimension: number;
  /** JPEG quality, 0-1. */
  quality: number;
}

/** Compute the target size, preserving aspect ratio and never upscaling. */
export function fitWithin(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Decode an image file and re-encode it as a downscaled JPEG. */
export async function resizeImageToJpeg(
  file: Blob,
  { maxDimension, quality }: ResizeOptions,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(
      bitmap.width,
      bitmap.height,
      maxDimension,
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas is not supported in this browser.");
    }
    // JPEG has no alpha channel; avoid black backgrounds for transparent PNGs.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Unable to encode image.")),
        "image/jpeg",
        quality,
      );
    });
  } finally {
    bitmap.close();
  }
}
