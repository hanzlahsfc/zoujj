import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirect";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // OAuth signups can't carry referral_code in user_metadata; it travels in
      // the callback ?ref= param or the zoujj_ref cookie set on the signup page.
      const ref =
        searchParams.get("ref") ??
        request.headers.get("cookie")?.match(/(?:^|;\s*)zoujj_ref=([^;]+)/)?.[1];
      if (ref) await supabase.rpc("claim_referral_code", { c: decodeURIComponent(ref) });
      const res = NextResponse.redirect(`${origin}${next}`);
      res.cookies.delete("zoujj_ref");
      return res;
    }
  }
  return NextResponse.redirect(`${origin}/login`);
}
