import Link from "next/link";
import AppHeader from "@/components/app-header";
import Photo from "@/components/photo";
import { requireCompleteMember } from "@/lib/member";
import { signVariant } from "@/lib/photos";
import type { GenderType } from "@/lib/matchmaking";
import type { SendQuestion } from "@/app/lounge/members/[id]/request-button";
import RespondForm from "./respond-form";
import ReopenForm from "./reopen-form";

export const instant = false;

type Req = {
  id: string;
  other_id: string;
  display_name: string;
  outgoing: boolean;
  status: "pending" | "pending_admin" | "accepted" | "rejected" | "admin_rejected" | "closed";
  created_at: string;
  photo_key: string | null;
  self_service: boolean;
};

function statusPill(r: Req) {
  if (r.status === "accepted") return { label: "Connected", cls: "bg-[#440D10]/10 text-[#440D10]", dot: "bg-[#440D10]" };
  if (r.status === "pending_admin") return { label: "Team review", cls: "bg-amber-50 text-amber-700", dot: "bg-amber-500" };
  if (r.status === "closed") return { label: "Closed", cls: "bg-neutral-100 text-neutral-600", dot: "bg-neutral-400" };
  if (r.status === "rejected" || r.status === "admin_rejected") return { label: "Declined", cls: "bg-neutral-100 text-neutral-500", dot: "bg-neutral-400" };
  return r.outgoing
    ? { label: "Awaiting reply", cls: "bg-neutral-100 text-neutral-500", dot: "bg-neutral-400" }
    : { label: "New", cls: "bg-neutral-100 text-neutral-500", dot: "bg-neutral-400" };
}

const fmt = (d: string) => new Date(d).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm px-6 py-12 text-center">
      <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-[#440D10]/10 text-[#440D10]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 5L2 7" /></svg>
      </span>
      <p className="mt-3 font-semibold text-neutral-900">{title}</p>
      <p className="mt-1 text-sm text-neutral-500">{text}</p>
      <Link href="/lounge/members" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#440D10] px-5 text-sm font-semibold text-white hover:bg-[#5a1419] active:scale-[0.97] transition-all">Browse members</Link>
    </div>
  );
}

export default async function RequestsPage({ searchParams }: PageProps<"/lounge/requests">) {
  const sp = await searchParams;
  const tab = sp.tab === "sent" ? "sent" : "received";
  const { supabase, user, profile } = await requireCompleteMember();
  const [{ data }, { data: myQa }] = await Promise.all([
    supabase.rpc("my_contact_requests"),
    supabase.rpc("get_my_qa"),
  ]);
  const reqs = (data ?? []) as Req[];

  type SenderAnswer = { question_id: number; question_ur: string | null; question_en: string; sort: number; answer: string };
  const freshIncoming = reqs.filter((r) => !r.outgoing && r.status === "pending" && !r.self_service);
  const answerRows = await Promise.all(
    freshIncoming.map((r) => supabase.rpc("get_request_answers", { p_connection_id: r.id }))
  );
  const senderAnswers = new Map<string, SenderAnswer[]>(
    freshIncoming.map((r, i) => [r.id, (answerRows[i].data?.answers ?? []) as SenderAnswer[]])
  );
  const unanswered: SendQuestion[] = (myQa ?? [])
    .filter((q: { my_answer_index: number | null }) => q.my_answer_index == null)
    .map((q: { question_id: number; question_en: string; question_ur: string | null; options: string[]; sort: number; target_gender: GenderType | null }) => ({
      question_id: q.question_id,
      question_en: q.question_en,
      question_ur: q.question_ur,
      options: q.options,
      sort: q.sort,
      target_gender: q.target_gender,
    }));

  const keys = (accepted: boolean) => reqs.filter((r) => r.photo_key && (r.status === "accepted") === accepted).map((r) => r.photo_key!);
  const [blur, clear] = await Promise.all([signVariant(supabase, keys(false), "blur"), signVariant(supabase, keys(true), "thumb")]);

  const incoming = reqs.filter((r) => !r.outgoing);
  const outgoing = reqs.filter((r) => r.outgoing);
  const fresh = incoming.filter((r) => r.status === "pending");
  const earlier = incoming.filter((r) => r.status !== "pending");
  const connected = reqs.filter((r) => r.status === "accepted").length;

  const avatar = (r: Req, size: string) => {
    const i = r.photo_key ? (r.status === "accepted" ? clear : blur).get(r.photo_key) : undefined;
    return <Photo webp={i?.webp ?? null} jpg={i?.jpg ?? null} alt="" className={`${size} rounded-full object-cover ring-2 ring-white shadow-sm`} />;
  };

  const row = (r: Req) => {
    const s = statusPill(r);
    const pill = (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${s.cls}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}
      </span>
    );
    const qa = r.self_service ? (
      <Link
        href={`/lounge/members/${r.other_id}`}
        className="shrink-0 rounded-full bg-[#440D10]/10 px-3 py-1.5 text-xs font-medium text-[#440D10] hover:bg-[#440D10]/15 transition-colors"
      >
        Contact details
      </Link>
    ) : (
      <Link
        href={`/lounge/qa/${r.id}`}
        className="shrink-0 flex items-center gap-1.5 rounded-full bg-[#440D10]/10 px-3 py-1.5 text-xs font-medium text-[#440D10] hover:bg-[#440D10]/15 transition-colors"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        Compatibility
      </Link>
    );
    if (!r.outgoing && r.status === "rejected") {
      return (
        <li key={r.id} className="flex items-center gap-3.5 px-4 sm:px-5 py-3.5 hover:bg-neutral-50 transition-colors">
          <Link href={`/lounge/members/${r.other_id}`} className="group flex flex-1 min-w-0 items-center gap-3.5">
            {avatar(r, "w-12 h-12 shrink-0")}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[15px] text-neutral-900 truncate">{r.display_name}</p>
              <p className="text-xs text-neutral-400 mt-0.5">{fmt(r.created_at)}</p>
            </div>
          </Link>
          {pill}
          <ReopenForm requestId={r.id} />
        </li>
      );
    }
    if (r.status === "accepted") {
      return (
        <li key={r.id} className="flex items-center gap-2 px-4 sm:px-5 py-3.5 hover:bg-neutral-50 transition-colors">
          <Link href={`/lounge/members/${r.other_id}`} className="group flex flex-1 min-w-0 items-center gap-3.5">
            {avatar(r, "w-12 h-12 shrink-0")}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[15px] text-neutral-900 truncate">{r.display_name}</p>
              <p className="text-xs text-neutral-400 mt-0.5">{fmt(r.created_at)}</p>
            </div>
          </Link>
          {qa}
          {pill}
        </li>
      );
    }
    return (
      <li key={r.id} className="flex items-center gap-2 px-4 sm:px-5 py-3.5 hover:bg-neutral-50 transition-colors">
        <Link href={`/lounge/members/${r.other_id}`} className="group flex flex-1 min-w-0 items-center gap-3.5 active:bg-neutral-100 rounded-lg transition-colors">
          {avatar(r, "w-12 h-12 shrink-0")}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[15px] text-neutral-900 truncate">{r.display_name}</p>
            <p className="text-xs text-neutral-400 mt-0.5">{fmt(r.created_at)}</p>
          </div>
          <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-neutral-400 group-hover:text-[#440D10] transition-colors">
            <span className="hidden min-[400px]:inline">View</span><Chevron />
          </span>
        </Link>
        {pill}
      </li>
    );
  };

  const tabLink = (id: "received" | "sent", label: string, count: number) => {
    const on = tab === id;
    return (
      <Link href={id === "sent" ? "/lounge/requests?tab=sent" : "/lounge/requests"} scroll={false}
        className={`flex-1 min-h-10 inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all ${on ? "bg-white text-[#440D10] shadow-sm" : "text-neutral-500 hover:text-neutral-800"}`}>
        {label}
        <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] leading-5 ${on ? "bg-[#440D10] text-white" : "bg-neutral-300/70 text-neutral-600"}`}>{count}</span>
      </Link>
    );
  };

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24">

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Requests</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {fresh.length > 0 ? `${fresh.length} new request${fresh.length > 1 ? "s" : ""} waiting for you` : "You're all caught up"}
            {connected > 0 && ` · ${connected} connected`}
          </p>
        </div>

        <div className="flex gap-1 rounded-full bg-neutral-200/60 p-1">
          {tabLink("received", "Received", incoming.length)}
          {tabLink("sent", "Sent", outgoing.length)}
        </div>

        {tab === "received" ? (
          incoming.length === 0 ? (
            <Empty title="No requests yet" text="When a member wants to connect, it'll show up here." />
          ) : (
            <>
              {fresh.length > 0 && (
                <section className="space-y-3">
                  <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-neutral-400">New</h2>
                  {fresh.map((r) => (
                    <div key={r.id} className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4 sm:p-5">
                      <div className="flex items-center gap-3.5">
                        <Link href={`/lounge/members/${r.other_id}`} className="shrink-0">{avatar(r, "w-14 h-14")}</Link>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-base text-neutral-900 truncate">{r.display_name}</p>
                          <p className="text-xs text-neutral-500 mt-0.5">Wants to connect · {fmt(r.created_at)}</p>
                        </div>
                        <Link href={`/lounge/members/${r.other_id}`}
                          className="shrink-0 inline-flex min-h-10 items-center gap-0.5 rounded-full border border-neutral-200 pl-3.5 pr-2.5 text-[13px] font-medium text-neutral-700 hover:border-[#440D10]/40 hover:text-[#440D10] active:scale-[0.97] transition-all">
                          View profile <Chevron />
                        </Link>
                      </div>
                      {!r.self_service && <div className="mt-4 rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Their answers — review before you decide</p>
                        {(senderAnswers.get(r.id) ?? []).length === 0 ? (
                          <p className="text-xs text-neutral-400">No compatibility answers submitted.</p>
                        ) : (
                          (senderAnswers.get(r.id) ?? []).map((a) => (
                            <div key={a.question_id} dir="rtl" lang="ur" className="text-right">
                              <p className="text-[13px] font-semibold text-neutral-800">
                                <span dir="ltr" className="font-sans text-[11px] font-bold text-[#440D10] ml-1">Q{a.sort}.</span>{" "}
                                {a.question_ur || a.question_en}
                              </p>
                              <p className="mt-0.5 text-[13px] font-medium text-[#440D10]">{a.answer}</p>
                            </div>
                          ))
                        )}
                      </div>}
                      <div className="mt-4">
                        <RespondForm
                          requestId={r.id}
                          name={r.display_name}
                          questions={r.self_service ? [] : unanswered}
                          selfService={r.self_service}
                        />
                      </div>
                    </div>
                  ))}
                </section>
              )}
              {earlier.length > 0 && (
                <section className="space-y-3">
                  <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-neutral-400">Earlier</h2>
                  <ul className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-neutral-100">
                    {earlier.map(row)}
                  </ul>
                </section>
              )}
            </>
          )
        ) : outgoing.length === 0 ? (
          <Empty title="No sent requests" text="Find someone you'd like to know and send a request." />
        ) : (
          <ul className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-neutral-100">
            {outgoing.map(row)}
          </ul>
        )}

        <p className="flex items-center justify-center gap-1.5 px-4 text-center text-xs text-neutral-400">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          Phone numbers stay private until both sides agree to connect. Self-service request acceptance shares the numbers directly.
        </p>
      </div>
    </main>
  );
}
