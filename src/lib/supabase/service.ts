import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only Supabase service-role client used strictly inside admin server actions
// (e.g. creating admin-managed auth users with email_confirm: true so zero emails/OTPs
// are sent to executive / home-visit clients, and rotating managed presentation passwords).
export function createServiceClient() {
  const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not configured. Add it to your server environment variables."
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
