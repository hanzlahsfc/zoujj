import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  parseWebsiteRegistrationTokenParams,
  verifyWebsiteRegistrationToken,
} from "@/lib/website-registration-token";

const HOME_URL = "https://zoujj.com/";
const NO_STORE = { "Cache-Control": "no-store" };

function redirectHome() {
  const response = NextResponse.redirect(HOME_URL);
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
    return redirectHome();
  }
  const { error } = await createServiceClient().rpc("record_website_registration_event", {
    registration_id: id,
    event_name: "home_clicked",
  });
  if (error) {
    return new Response("Your registration remains saved. Please try again.", {
      status: 503,
      headers: NO_STORE,
    });
  }
  return redirectHome();
}
