import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirect";
import { parseEventSlug } from "../event-param";
import { applyEventToUser } from "../apply-event";

const NO_STORE = { "Cache-Control": "no-store" };

export function HEAD() {
  return new Response(null, { status: 204, headers: NO_STORE });
}

/**
 * Post-auth landing for signup links that carry an event slug.
 * The OAuth / email-confirmation callback redirects here after the session
 * exists, this route writes profiles.event_id from the resolved slug, then
 * continues to the safe `next` destination.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeRedirectPath(url.searchParams.get("next"));
  const slug = parseEventSlug(url.searchParams.get("slug"));
  if (slug) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data.user?.id) await applyEventToUser(data.user.id, slug);
    } catch {
      // Never block the post-auth redirect; unknown events are ignored.
    }
  }
  const response = NextResponse.redirect(new URL(next, url.origin));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
