import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export const instant = false;

type E = { id: number; user_id: string | null; actor_email: string | null; event_type: string; target_id: string | null; meta: unknown; created_at: string };
const TYPES = ["", "admin.", "managed_account.", "contact_request.", "member.", "account.", "payment.", "referral."];

export default async function AuditLog({ searchParams }: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : "";
  const before = Number(sp.before) || null;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_events", { p_type: type || null, p_limit: 50, p_before: before });
  const rows = (data ?? []) as E[];
  const last = rows[rows.length - 1];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Audit log</h1>
      <div className="flex gap-2 flex-wrap text-xs">
        {TYPES.map((t) => (
          <Link key={t} href={`/admin/audit${t ? `?type=${t}` : ""}`} className={`rounded-full px-3 py-1 border ${t === type ? "bg-[#440D10] text-white border-[#440D10]" : "bg-white border-neutral-200"}`}>{t ? t.replace(/\.$/, "") : "all"}</Link>
        ))}
      </div>
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full text-xs">
          <thead className="text-neutral-500 text-left border-b border-neutral-100"><tr><th className="p-3">When</th><th className="p-3">Actor</th><th className="p-3">Event</th><th className="p-3">Target</th><th className="p-3">Details</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="p-3 whitespace-nowrap text-neutral-500">{new Date(e.created_at).toLocaleString("en-PK")}</td>
                <td className="p-3">{e.actor_email ?? "-"}</td>
                <td className="p-3 font-mono">{e.event_type}</td>
                <td className="p-3">{e.target_id ? <Link href={`/admin/users/${e.target_id}`} className="font-mono text-[#440D10] hover:underline">{e.target_id.slice(0, 8)}</Link> : "-"}</td>
                <td className="p-3 font-mono text-neutral-500 max-w-xs truncate">{e.meta ? JSON.stringify(e.meta) : ""}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-neutral-400">No events.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length === 50 && last && <Link href={`/admin/audit?${new URLSearchParams({ ...(type && { type }), before: String(last.id) })}`} className="inline-block text-sm border border-neutral-200 rounded-lg px-3 py-1.5 bg-white">Older →</Link>}
    </div>
  );
}
