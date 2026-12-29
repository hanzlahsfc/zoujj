import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { formatEventDate, type ZoujjEvent } from "@/lib/events";
import { EventForm } from "./event-forms";

export const instant = false;

export default async function AdminEventsPage() {
  await connection();
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_events_list");
  const events = (data ?? []) as ZoujjEvent[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">
          Events <span className="text-neutral-400 font-normal text-base">({events.length})</span>
        </h1>
        <p className="text-sm text-neutral-500 mt-0.5">
          Each event has its own attendee directory. Open an event to edit it, see its applicants, or move attendees into the main directory.
        </p>
      </div>

      <details className="bg-white border border-neutral-200 rounded-2xl shadow-sm">
        <summary className="cursor-pointer select-none p-4 text-sm font-semibold text-[#440D10]">
          + Create event / نیا ایونٹ بنائیں
        </summary>
        <div className="p-4 pt-0 border-t border-neutral-100">
          <div className="pt-4">
            <EventForm mode="create" />
          </div>
        </div>
      </details>

      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
          Could not load events: {error.message}
        </p>
      )}

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead className="text-xs text-neutral-500 text-left border-b border-neutral-100">
            <tr>
              <th className="p-3">Event</th>
              <th className="p-3">Date</th>
              <th className="p-3">Venue</th>
              <th className="p-3">City</th>
              <th className="p-3">Registration</th>
              <th className="p-3 text-right">Applicants</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {events.map((e) => (
              <tr key={e.id} className="hover:bg-neutral-50">
                <td className="p-3">
                  <Link href={`/admin/events/${e.id}`} className="font-medium text-[#440D10] hover:underline">
                    {e.name}
                  </Link>
                  <p className="text-xs text-neutral-500 font-mono">{e.slug}</p>
                </td>
                <td className="p-3 whitespace-nowrap text-neutral-600">
                  {formatEventDate(e.event_date) || "—"}
                  {e.time_label ? <p className="text-xs text-neutral-400">{e.time_label}</p> : null}
                </td>
                <td className="p-3 text-neutral-600">{e.venue}</td>
                <td className="p-3 text-neutral-600">{e.city}</td>
                <td className="p-3">
                  <span
                    className={`text-[11px] font-medium whitespace-nowrap rounded-full px-2.5 py-0.5 border ${
                      e.registration_open
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-neutral-100 text-neutral-500 border-neutral-200"
                    }`}
                  >
                    {e.registration_open ? "Open" : "Closed"}
                  </span>
                </td>
                <td className="p-3 text-right tabular-nums text-neutral-700">{e.applicant_count ?? 0}</td>
                <td className="p-3 text-right">
                  <Link href={`/admin/events/${e.id}`} className="whitespace-nowrap text-[#440D10] font-medium hover:underline">
                    Manage ›
                  </Link>
                </td>
              </tr>
            ))}
            {events.length === 0 && !error && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-neutral-400">
                  No events yet. Use “Create event” above to add the first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
