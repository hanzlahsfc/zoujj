"use client";

/**
 * Shared client-side photo preparation + upload.
 *
 * Why this exists: the old uploader used createImageBitmap() and fell back to
 * the raw file, so an iPhone HEIC or a large PNG was posted untouched. The
 * request could then fail or time out, and because nothing caught the rejection
 * the button sat on "Uploading…" forever with no message.
 *
 * This module always returns a usable result: either a compressed JPEG blob
 * that fits the server limit, or a human-readable error explaining exactly what
 * to do next.
 */

export type PrepareResult = { blob: Blob } | { error: string };
export type UploadResult = { ok: true } | { ok: false; error: string };

const MAX_EDGE = 1600;
/** Server accepts 5 MB; keep a margin for multipart overhead. */
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i;

function isHeic(file: File) {
  return /^image\/hei[cf]$/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

type Decoded = { source: ImageBitmap | HTMLImageElement; width: number; height: number };

async function decode(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      if (bmp.width && bmp.height) return { source: bmp, width: bmp.width, height: bmp.height };
    } catch {
      // fall through to <img>, which decodes HEIC in Safari
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img.naturalWidth && img.naturalHeight ? { source: img, width: img.naturalWidth, height: img.naturalHeight } : null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function canvasToJpeg(source: CanvasImageSource, width: number, height: number, quality: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality));
}

/** Downscale, re-encode as JPEG and guarantee the result fits the upload limit. */
export async function preparePhoto(file: File): Promise<PrepareResult> {
  if (!file.size) return { error: "That file is empty. Please choose a photo." };
  if (!ALLOWED_TYPES.includes(file.type) && !EXT_RE.test(file.name)) {
    return { error: "That file is not an image. Use a JPG, PNG, WEBP or HEIC photo." };
  }

  const decoded = await decode(file);
  if (!decoded) {
    return {
      error: isHeic(file)
        ? "iPhone HEIC photos cannot be read in this browser. Share or export the photo as JPG (or take a screenshot) and upload that instead."
        : "That image could not be opened. Try a JPG or PNG.",
    };
  }

  const attempts: [number, number][] = [
    [MAX_EDGE, 0.85],
    [1400, 0.8],
    [1200, 0.75],
    [1000, 0.7],
  ];

  let smallest = Number.POSITIVE_INFINITY;
  for (const [edge, quality] of attempts) {
    const scale = Math.min(1, edge / Math.max(decoded.width, decoded.height));
    const w = Math.max(1, Math.round(decoded.width * scale));
    const h = Math.max(1, Math.round(decoded.height * scale));
    const blob = await canvasToJpeg(decoded.source, w, h, quality);
    if (!blob) continue;
    if (blob.size <= MAX_BYTES) return { blob };
    smallest = Math.min(smallest, blob.size);
  }

  if (decoded.source instanceof ImageBitmap) decoded.source.close();
  return {
    error:
      smallest === Number.POSITIVE_INFINITY
        ? "That photo could not be processed. Try a different image."
        : `That photo is too large (${(smallest / (1024 * 1024)).toFixed(1)} MB after compression). Please use a smaller photo.`,
  };
}

/**
 * POST the prepared blob with real progress and a hard timeout, so a dead
 * connection can never leave the UI spinning.
 */
export function uploadPhoto(
  url: string,
  blob: Blob,
  fields: Record<string, string> = {},
  onProgress?: (percent: number) => void,
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const form = new FormData();
    form.append("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
    for (const [key, value] of Object.entries(fields)) form.append(key, value);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = TIMEOUT_MS;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve({ ok: true });

      let message = "";
      try {
        const body = JSON.parse(xhr.responseText) as { error?: string };
        message = body?.error ?? "";
      } catch {
        // non-JSON error page
      }

      const fallback =
        xhr.status === 401
          ? "Your session expired. Refresh the page and sign in again."
          : xhr.status === 403
            ? "You are not allowed to upload this photo."
            : xhr.status === 409
              ? "You have reached the photo limit."
              : xhr.status === 413
                ? "That photo is too large. Try a smaller one."
                : xhr.status === 415
                  ? "That image type is not supported. Use a JPG or PNG."
                  : xhr.status === 422
                    ? "That image could not be read. Try a different photo."
                    : xhr.status === 429
                      ? "Too many uploads. Wait a minute and try again."
                      : xhr.status >= 500
                        ? "The server could not save the photo. Please try again."
                        : "Upload failed. Please try again.";

      resolve({ ok: false, error: message || fallback });
    };

    xhr.onerror = () => resolve({ ok: false, error: "Connection lost while uploading. Check your internet and try again." });
    xhr.ontimeout = () => resolve({ ok: false, error: "The upload timed out. Move closer to your router or use a smaller photo, then try again." });
    xhr.onabort = () => resolve({ ok: false, error: "Upload cancelled." });

    xhr.send(form);
  });
}
