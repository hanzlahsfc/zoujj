import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { removePhotoFiles } from "@/lib/storage-cleanup";


async function notSuspended(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: me } = await supabase.from("profiles").select("status, is_profile_locked, is_admin_managed").eq("id", userId).single();
  if (me?.status === "suspended") return NextResponse.json({ error: "account suspended" }, { status: 403 });
  if (me?.is_profile_locked || me?.is_admin_managed) {
    return NextResponse.json({ error: "This profile is locked and managed by the ZOUJJ team." }, { status: 403 });
  }
  return null;
}

// PATCH → make primary
export async function PATCH(_req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const blocked = await notSuspended(supabase, user.id);
  if (blocked) return blocked;
  const { error } = await supabase.rpc("set_primary_photo", { photo: id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

// DELETE → remove row + every stored variant
export async function DELETE(_req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const blocked = await notSuspended(supabase, user.id);
  if (blocked) return blocked;
  const { data: photo } = await supabase.from("profile_photos").select("id, url").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!photo) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { error } = await supabase.from("profile_photos").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await removePhotoFiles(supabase, [photo.url]);
  return NextResponse.json({ ok: true });
}
