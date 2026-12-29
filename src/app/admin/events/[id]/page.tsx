import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { formatEventDate, type ZoujjEvent } from "@/lib/events";
import { EventForm, MoveToMainButton } from "../event-forms";
import { FeePaidButton } from "./fee-paid-button";

export const instant = false;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ApplicantRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  city: string | null;
  status: string;
  is_complete: boolean | null;
  is_visible: boolean | null;
  request_count: number | null;
  created_at: string | null;
};

type RegistrationRow = {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  mobile: string | null;
  attendees: number | null;
  fee_pkr: number | null;
  paid: boolean | null;
  paid_at: string | null;
  created_at: string | null;
  is_complete: boolean | null;
  is_visible: boolean | null;
};

function pkr(amount: number) {
  return `Rs ${Math.round(amount).toLocaleString("en-PK")}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" });
}

function BoolBadge({ value, yes, no }: { value: boolean | null | undefined; yes: string; no: string }) {
  if (value === null || value === undefined) {
    return <span className="text-neutral-400">—</span>;
  }
  return (
    <span
      className={`text-[11px] font-medium whitespace-nowrap rounded-full px-2.5 py-0.5 border ${
        value
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : "bg-neutral-100 text-neutral-500 border-neutral-200"
      }`}
    >
      {value ? yes : no}
    </span>
  );
}

export default async function AdminEventDetail({ params }: PageProps<"/admin/events/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  await connection();
  const { supabase } = await requireAdmin();

  const [listRes, applicantsRes, registrationsRes] = await Promise.all([
    supabase.rpc("admin_events_list"),
    supabase.rpc("admin_event_applicants", { p_event: id }),
    supabase.rpc("admin_event_registrations", { p_event: id }),
  ]);

  if (listRes.error) {
    throw new Error(`Failed to load events: ${listRes.error.message}`);
  }
  const event = ((listRes.data ?? []) as ZoujjEvent[]).find((e) => e.id === id);
  if (!event) notFound();

  const applicants = (applicantsRes.data ?? []) as ApplicantRow[];
  const applicantsError = applicantsRes.error?.message ?? null;

  const registrations = (registrationsRes.data ?? []) as RegistrationRow[];
  const registrationsError = registrationsRes.error?.message ?? null;
  const totalAttendees = registrations.reduce((sum, r) => sum + (Number(r.attendees) || 0), 0);
  const expectedAmount = registrations.reduce((sum, r) => sum + (Number(r.fee_pkr) || 0), 0);
  const collectedAmount = registrations.reduce(
    (sum, r) => sum + (r.paid ? Number(r.fee_pkr) || 0 : 0),
    0,
  );
  const pendingAmount = expectedAmount - collectedAmount;

  return (
    <div className="space-y-6">
      <Link href="/admin/events" className="inline-block text-sm text-neutral-500 hover:text-[#440D10]">
        ← Events
      </Link>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold">{event.name}</h1>
            <span
              className={`text-xs font-medium rounded-full px-2.5 py-0.5 border ${
                event.registration_open
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-neutral-100 text-neutral-500 border-neutral-200"
              }`}
            >
              Registration {event.registration_open ? "open" : "closed"}
            </span>
          </div>
          <p className="text-sm text-neutral-500 mt-0.5">
            {formatEventDate(event.event_date) || "—"}
            {event.time_label ? ` · ${event.time_label}` : ""}
            {" · "}
            {event.venue}, {event.city}
          </p>
          <p className="text-xs text-neutral-400 font-mono mt-0.5">/{event.slug}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums">{applicants.length}</p>
          <p className="text-xs text-neutral-500">applicant{applicants.length === 1 ? "" : "s"}</p>
        </div>
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-sm">Event details</h2>
        <p className="text-xs text-neutral-500 mt-0.5 mb-4">
          Changes update the event landing page, signup link and attendee directory.
        </p>
        <EventForm
          key={`${event.id}:${event.updated_at ?? ""}`}
          mode="edit"
          event={event}
        />
      </section>

      <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="font-semibold text-sm">
            Entry fees <span className="text-neutral-400 font-normal">({registrations.length})</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Entry fee is per person attending, including parents.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: "Registered candidates", value: String(registrations.length), tone: "text-neutral-900" },
            { label: "Total attendees", value: String(totalAttendees), tone: "text-neutral-900" },
            { label: "Expected amount", value: pkr(expectedAmount), tone: "text-neutral-900" },
            { label: "Collected amount", value: pkr(collectedAmount), tone: "text-emerald-700" },
            { label: "Pending amount", value: pkr(pendingAmount), tone: pendingAmount > 0 ? "text-amber-700" : "text-neutral-900" },
          ].map((s) => (
            <div key={s.label} className="border border-neutral-200 rounded-xl px-4 py-3 bg-neutral-50/40">
              <p className="text-[11px] text-neutral-500">{s.label}</p>
              <p className={`text-lg font-semibold tabular-nums mt-0.5 whitespace-nowrap ${s.tone}`}>{s.value}</p>
            </div>
          ))}
        </div>

        {registrationsError && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            Could not load entry fees: {registrationsError}
          </p>
        )}

        <div className="border border-neutral-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-neutral-500 text-left border-b border-neutral-100 bg-neutral-50/60">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Email</th>
                <th className="p-3">Mobile</th>
                <th className="p-3 text-right">Attendees</th>
                <th className="p-3 text-right">Fee</th>
                <th className="p-3">Payment</th>
                <th className="p-3">Paid date</th>
                <th className="p-3">Joined</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {registrations.map((r) => {
                const name = r.full_name || "Unnamed";
                const fee = Number(r.fee_pkr) || 0;
                return (
                  <tr key={r.id} className="hover:bg-neutral-50 align-top">
                    <td className="p-3 whitespace-nowrap">
                      <Link href={`/admin/users/${r.user_id}`} className="font-medium text-[#440D10] hover:underline">
                        {name}
                      </Link>
                    </td>
                    <td className="p-3 text-neutral-600">
                      {r.email ? <span className="text-xs break-all">{r.email}</span> : <span className="text-neutral-400">—</span>}
                    </td>
                    <td className="p-3 text-neutral-600 whitespace-nowrap text-xs">{r.mobile || "—"}</td>
                    <td className="p-3 text-right tabular-nums text-neutral-700">{r.attendees ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums text-neutral-700 whitespace-nowrap">{pkr(fee)}</td>
                    <td className="p-3">
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap rounded-full px-2.5 py-0.5 border ${
                          r.paid
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {r.paid ? "Paid" : "Unpaid"}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-neutral-500 whitespace-nowrap">{formatDate(r.paid_at)}</td>
                    <td className="p-3 text-xs text-neutral-500 whitespace-nowrap">{formatDate(r.created_at)}</td>
                    <td className="p-3">
                      <FeePaidButton
                        registrationId={r.id}
                        eventId={id}
                        paid={Boolean(r.paid)}
                        name={name}
                        feeLabel={pkr(fee)}
                      />
                    </td>
                  </tr>
                );
              })}
              {registrations.length === 0 && !registrationsError && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-neutral-400">
                    No entry fee registrations for this event yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div>
          <h2 className="font-semibold text-sm">
            Applicants <span className="text-neutral-400 font-normal">({applicants.length})</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Attendees who registered through this event. Moving someone to the main directory sets their event to none; nothing else about their profile changes.
          </p>
        </div>

        {applicantsError && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            Could not load applicants: {applicantsError}
          </p>
        )}

        <div className="border border-neutral-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-neutral-500 text-left border-b border-neutral-100 bg-neutral-50/60">
              <tr>
                <th className="p-3">Applicant</th>
                <th className="p-3">City</th>
                <th className="p-3">Profile</th>
                <th className="p-3">Directory</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Requests</th>
                <th className="p-3">Joined</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {applicants.map((a) => (
                <tr key={a.id} className="hover:bg-neutral-50 align-top">
                  <td className="p-3">
                    <Link href={`/admin/users/${a.id}`} className="font-medium text-[#440D10] hover:underline">
                      {a.full_name || "Unnamed"}
                    </Link>
                    {a.email ? <p className="text-xs text-neutral-500 break-all">{a.email}</p> : null}
                  </td>
                  <td className="p-3 text-neutral-600 whitespace-nowrap">{a.city || "—"}</td>
                  <td className="p-3">
                    <BoolBadge value={a.is_complete} yes="Complete" no="Incomplete" />
                  </td>
                  <td className="p-3">
                    <BoolBadge value={a.is_visible} yes="Visible" no="Hidden" />
                  </td>
                  <td className="p-3">
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap rounded-full px-2.5 py-0.5 border ${
                        a.status === "suspended"
                          ? "bg-red-50 text-red-700 border-red-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {a.status || "—"}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums text-neutral-700">{a.request_count ?? 0}</td>
                  <td className="p-3 text-xs text-neutral-500 whitespace-nowrap">
                    {a.created_at ? new Date(a.created_at).toLocaleDateString("en-PK") : "—"}
                  </td>
                  <td className="p-3">
                    <MoveToMainButton userId={a.id} name={a.full_name || a.email || "this applicant"} eventId={id} />
                  </td>
                </tr>
              ))}
              {applicants.length === 0 && !applicantsError && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-neutral-400">
                    No applicants in this event yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
