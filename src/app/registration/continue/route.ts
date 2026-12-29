import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  parseWebsiteRegistrationTokenParams,
  verifyWebsiteRegistrationToken,
} from "@/lib/website-registration-token";

const NO_STORE = { "Cache-Control": "no-store" };

function redirectNoStore(target: URL | string) {
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function HEAD() {
  return new Response(null, { status: 204, headers: NO_STORE });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const { id, expires, signature } = parseWebsiteRegistrationTokenParams(url.searchParams);
  if (!verifyWebsiteRegistrationToken(id, expires, signature)) {
    return redirectNoStore(new URL("/login?notice=registration-link-expired", url.origin));
  }
  const db = createServiceClient();
  const { data, error: lookupError } = await db
    .from("website_registrations")
    .select("submission_id")
    .eq("submission_id", id)
    .maybeSingle();
  if (lookupError) {
    return new Response("We could not open your saved registration. Please try again.", {
      status: 503,
      headers: NO_STORE,
    });
  }
  if (!data) {
    return redirectNoStore(new URL("/login?notice=registration-not-found", url.origin));
  }
  const { error } = await db.rpc("record_website_registration_event", {
    registration_id: id,
    event_name: "login_started",
  });
  if (error) {
    return new Response("We could not open your saved registration. Please try again.", {
      status: 503,
      headers: NO_STORE,
    });
  }
  const next = `/lounge/website-registration?submission=${id}`;
  return redirectNoStore(new URL(`/login?next=${encodeURIComponent(next)}`, url.origin));
}
