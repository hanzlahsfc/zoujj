import type { ReactNode } from "react";
import BottomNav from "@/components/bottom-nav";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function LoungeLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let hidePackages = false;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_complete")
      .eq("id", user.id)
      .maybeSingle();
    // Packages stay out of the bottom bar until the profile is complete.
    hidePackages = !profile || !profile.is_complete;
  }

  return (
    <>
      {children}
      <BottomNav hidePackages={hidePackages} />
    </>
  );
}
