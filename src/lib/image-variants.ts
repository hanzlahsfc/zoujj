import "server-only";
import sharp from "sharp";

// Server-side variants from an uploaded (already client-compressed) image.
// Output: thumb (320), medium (1000), blur (heavily blurred 480) - each as WebP + JPEG.
export async function buildVariants(input: Buffer) {
  const base = sharp(input, { failOn: "error", limitInputPixels: 40_000_000 }).rotate(); // honour EXIF, then strip it
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new Error("invalid image");

  const sized = (w: number) => base.clone().resize({ width: w, height: w, fit: "inside", withoutEnlargement: true });
  const thumb = sized(320);
  const medium = sized(1000);
  // tiny downscale + blur so no detail survives, then scale back up for display
  const blurSrc = await base.clone().resize({ width: 32, height: 32, fit: "inside" }).blur(2).toBuffer();
  const blur = sharp(blurSrc).resize({ width: 480, height: 480, fit: "inside" }).blur(12);

  const [thumbWebp, thumbJpg, mediumWebp, mediumJpg, blurWebp, blurJpg] = await Promise.all([
    thumb.clone().webp({ quality: 78 }).toBuffer(),
    thumb.clone().jpeg({ quality: 80, mozjpeg: true }).toBuffer(),
    medium.clone().webp({ quality: 80 }).toBuffer(),
    medium.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer(),
    blur.clone().webp({ quality: 60 }).toBuffer(),
    blur.clone().jpeg({ quality: 60 }).toBuffer(),
  ]);
  return {
    photos: { "thumb.webp": thumbWebp, "thumb.jpg": thumbJpg, "medium.webp": mediumWebp, "medium.jpg": mediumJpg },
    blur: { "blur.webp": blurWebp, "blur.jpg": blurJpg },
  };
}
