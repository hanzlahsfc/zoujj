import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export function parseWebsiteRegistrationTokenParams(searchParams: URLSearchParams) {
  const rawId = searchParams.get("id") ?? "";
  const rawExpires = searchParams.get("expires") ?? "";
  const id = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  const expires = /^\d+$/.test(rawExpires) ? Number(rawExpires) : NaN;
  const signature = searchParams.get("sig") ?? "";
  return { id, expires, signature };
}

export function verifyWebsiteRegistrationToken(
  id: number,
  expires: number,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const secret = process.env.WEBSITE_REGISTRATION_SECRET?.trim();
  if (!secret || !Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(expires)) return false;
  if (expires < nowSeconds || expires > nowSeconds + 91 * 24 * 60 * 60 || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(`zoujj-registration|${id}|${expires}`).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
