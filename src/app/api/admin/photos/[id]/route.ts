import { NextResponse } from "next/server";
import { removePhotoFiles } from "@/lib/storage-cleanup";
import { createClient } from "@/lib/supabase/server";

async function requireAdminClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) } as const;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "admin") return { error: NextResponse.json({ error: "admin only" }, { status: 403 }) } as const;
  return { supabase, user } as const;
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/photos/[id]">) {
  const { id } = await ctx.params;
  const gate = await requireAdminClient();
  if ("error" in gate) return gate.error;
  const { supabase } = gate;

  const url = new URL(req.url);
  const userId = url.searchParams.get("user_id") ?? "";
  const { data: photo } = await supabase.from("profile_photos").select("id, user_id").eq("id", id).maybeSingle();
  if (!photo || (userId && photo.user_id !== userId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { error } = await supabase.rpc("set_primary_photo", { photo: id });
  // set_primary_photo may require ownership; fall back to direct admin update
  if (error) {
    await supabase.from("profile_photos").update({ is_primary: false }).eq("user_id", photo.user_id);
    const { error: e2 } = await supabase.from("profile_photos").update({ is_primary: true }).eq("id", id);
    if (e2) return NextResponse.json({ error: e2.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/photos/[id]">) {
  const { id } = await ctx.params;
  const gate = await requireAdminClient();
  if ("error" in gate) return gate.error;
  const { supabase } = gate;

  const url = new URL(req.url);
  const userId = url.searchParams.get("user_id") ?? "";
  const { data: photo } = await supabase.from("profile_photos").select("id, url, user_id").eq("id", id).maybeSingle();
  if (!photo || (userId && photo.user_id !== userId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { error } = await supabase.from("profile_photos").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await removePhotoFiles(supabase, [photo.url]);
  return NextResponse.json({ ok: true });
}
