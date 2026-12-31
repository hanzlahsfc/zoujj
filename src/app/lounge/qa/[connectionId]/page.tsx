import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppHeader from "@/components/app-header";
import { requireCompleteMember } from "@/lib/member";
import QAPanel, { type MatchmakingState } from "./qa-panel";

export const instant = false;

export default async function ConnectionQAPage({
  params,
}: {
  params: Promise<{ connectionId: string }>;
}) {
  const { connectionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(connectionId)) notFound();

  const { supabase, user, profile } = await requireCompleteMember();
  const { data: requestRows } = await supabase.rpc("my_contact_requests");
  if (profile?.self_service_paid || (requestRows ?? []).some((r: { id: string; self_service?: boolean }) => r.id === connectionId && r.self_service)) {
    redirect("/lounge/requests");
  }
  const { data, error } = await supabase.rpc("get_connection_matchmaking", {
    p_connection_id: connectionId,
  });
  if (error || !data) notFound();

  const state = data as unknown as MatchmakingState;

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 max-md:pb-24 space-y-5">
        <div>
          <div className="flex items-center gap-3 text-xs font-medium text-neutral-400">
            <Link href="/lounge/requests" className="hover:text-[#440D10] transition-colors">
              ← Requests
            </Link>
            {state.status === "accepted" && (
              <>
                <span>·</span>
                <Link
                  href={`/lounge/members/${state.other_id}`}
                  className="hover:text-[#440D10] transition-colors"
                >
                  View {state.other_name}&apos;s profile
                </Link>
              </>
            )}
          </div>
          <h1 className="mt-1.5 text-xl sm:text-2xl font-semibold text-neutral-900">
            Matchmaking Compatibility · {state.other_name}
          </h1>
          {state.status === "accepted" && (
            <p className="text-sm text-neutral-500 mt-1">
              Review compatibility answers and choose how both families would like to move forward.
            </p>
          )}
        </div>

        <QAPanel initial={state} />
      </div>
    </main>
  );
}
