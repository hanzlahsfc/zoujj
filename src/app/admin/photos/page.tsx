import Link from "next/link";
import Photo from "@/components/photo";
import { requireAdmin } from "@/lib/admin";
import { signVariant } from "@/lib/photos";
import { ModerateForm } from "../forms";

export const instant = false;

type Q = { id: string; user_id: string; url: string; display_name: string; created_at: string };

export default async function PhotoQueue() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_photo_queue", { p_limit: 48 });
  const rows = (data ?? []) as Q[];
  const signed = await signVariant(supabase, rows.map((r) => r.url), "medium");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Photo moderation</h1>
        <p className="text-sm text-neutral-500 mt-1">New uploads, oldest first. Removing a photo deletes all its files; the next photo becomes primary.</p>
      </div>
      {rows.length === 0 && <div className="bg-white border border-neutral-200 rounded-2xl p-10 text-center text-sm text-neutral-400 shadow-sm">Queue is empty.</div>}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {rows.map((r) => {
          const s = signed.get(r.url);
          return (
            <div key={r.id} className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
              <Photo webp={s?.webp ?? null} jpg={s?.jpg ?? null} alt="" className="w-full aspect-square object-cover" />
              <div className="p-3 space-y-2">
                <Link href={`/admin/users/${r.user_id}`} className="text-sm font-medium text-[#440D10] hover:underline">{r.display_name}</Link>
                <ModerateForm photoId={r.id} canApprove />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
