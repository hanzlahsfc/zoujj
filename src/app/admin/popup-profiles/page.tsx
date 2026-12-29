import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { formatHeightCm } from "@/lib/options";
import { createServiceClient } from "@/lib/supabase/service";
import {
  getPopupRegistrationProgress,
  type WebsiteRegistrationRow,
} from "@/lib/website-registration-progress";
import { applySubmissionToMember } from "./actions";

export const instant = false;
export const metadata = { title: "Popup profiles | Zoujj Admin" };

const PAGE_SIZE = 40;
const MAX_PAGE = 10_000;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  }).format(new Date(value));
}

function escapeIlike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function isSafePhotoUrl(url: unknown): url is string {
  return typeof url === "string" && url.startsWith("https://zoujj.com/");
}

export default async function PopupProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; email?: string | string[]; apply?: string | string[] }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const applyState = typeof params.apply === "string" ? params.apply : "";
  const rawPage = typeof params.page === "string" ? Number(params.page) : NaN;
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, MAX_PAGE) : 0;
  const email = typeof params.email === "string" ? params.email.trim().slice(0, 254) : "";
  const db = createServiceClient();
  let query = db
    .from("website_registrations")
    .select(
      "submission_id,email,details,photos,claimed_by,created_at,login_started_at,last_login_started_at,login_attempts,home_clicked_at,account_user_id,account_created_at,email_verified_at,authenticated_at,claimed_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (email) query = query.ilike("email", `%${escapeIlike(email)}%`);
  const { data, count, error } = await query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (error) throw new Error("Could not load popup registrations.");
  const rows = (data ?? []) as WebsiteRegistrationRow[];

  // Claimed registrations scrub details/photos after applying them to public.profiles;
  // load the linked member profiles so claimed rows still display name and profession.
  const claimedIds = Array.from(
    new Set(rows.map((row) => row.claimed_by).filter((id): id is string => Boolean(id))),
  );
  const profilesById = new Map<string, { full_name: string | null; profession: string | null }>();
  if (claimedIds.length > 0) {
    const { data: linkedProfiles } = await db
      .from("profiles")
      .select("id,full_name,profession")
      .in("id", claimedIds);
    for (const profile of linkedProfiles ?? []) {
      profilesById.set(profile.id, {
        full_name: profile.full_name,
        profession: profile.profession,
      });
    }
  }

  const total = count ?? 0;
  const hasPrevious = page > 0;
  const hasNext = (page + 1) * PAGE_SIZE < total;
  const pageUrl = (nextPage: number) => {
    const query = new URLSearchParams();
    if (email) query.set("email", email);
    query.set("page", String(nextPage));
    return `/admin/popup-profiles?${query}`;
  };

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">Popup profiles</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} submitted profile{total === 1 ? "" : "s"}. “Likely left” means no further tracked activity for 48 hours.
          Use “Approve and create profile” for applicants without an account, or “Apply submission to member” when the applicant already signed up.
        </p>
      </div>

      {applyState === "done" && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Submission applied to the member profile.
        </p>
      )}
      {(applyState === "unavailable" || applyState === "invalid") && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Could not apply this submission. It may already be linked, or the member account does not match.
        </p>
      )}

      <form className="flex gap-2">
        <input
          type="search"
          name="email"
          defaultValue={email}
          placeholder="Search by email"
          className="min-h-10 flex-1 rounded-lg border border-neutral-200 bg-white px-3 text-sm"
        />
        <button className="rounded-lg bg-[#440d10] px-4 text-sm font-semibold text-white">Search</button>
        {email && (
          <Link
            href="/admin/popup-profiles"
            className="inline-flex items-center rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-600 hover:bg-neutral-50"
          >
            Clear
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-5 text-sm text-neutral-500">No popup profiles found.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const details = row.details ?? {};
            const linkedProfile = row.claimed_by ? profilesById.get(row.claimed_by) : undefined;
            const name = String(details.full_name || linkedProfile?.full_name || "(Name not available)");
            const profession = String(details.profession || linkedProfile?.profession || "Profession not provided");
            const state = getPopupRegistrationProgress(row);
            const safePhotos = (row.photos ?? []).filter((photo) => isSafePhotoUrl(photo.url));
            return (
              <article key={row.submission_id} className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-neutral-900">{name}</h2>
                    <p className="mt-0.5 text-sm text-neutral-600">{row.email}</p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {profession} · Submitted {formatDate(row.created_at)}
                    </p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${state.style}`}>{state.label}</span>
                </div>

                <div className="mt-3 grid gap-2 text-xs text-neutral-500 sm:grid-cols-2">
                  <p>
                    Sign-in opened {formatDate(row.login_started_at)} · {row.login_attempts} attempt{row.login_attempts === 1 ? "" : "s"}
                    {row.login_attempts > 1 && row.last_login_started_at ? ` (last ${formatDate(row.last_login_started_at)})` : ""}
                  </p>
                  <p>Homepage selected {formatDate(row.home_clicked_at)}</p>
                  <p>Account created {formatDate(row.account_created_at)}</p>
                  <p>Email verified {formatDate(row.email_verified_at)}</p>
                  <p>App sign-in {formatDate(row.authenticated_at)}</p>
                  <p>Profile confirmed {formatDate(row.claimed_at)}</p>
                </div>

                {row.claimed_by ? (
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <Link className="text-sm font-semibold text-[#440d10] underline" href={`/admin/users/${row.claimed_by}`}>
                      Open member profile
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {!row.account_user_id && (
                        <Link
                          href={`/admin/users/new/full?submission=${row.submission_id}`}
                          className="inline-flex min-h-10 items-center rounded-lg bg-[#440d10] px-4 text-sm font-semibold text-white hover:bg-[#5a1419]"
                        >
                          Approve and create profile
                        </Link>
                      )}
                      {row.account_user_id && (
                        <Link className="text-sm font-semibold text-[#440d10] underline" href={`/admin/users/${row.account_user_id}`}>
                          Open member account
                        </Link>
                      )}
                      {row.account_user_id && (
                        <form action={applySubmissionToMember}>
                          <input type="hidden" name="submission_id" value={row.submission_id} />
                          <input type="hidden" name="user_id" value={row.account_user_id} />
                          <button className="inline-flex min-h-10 items-center rounded-lg bg-[#440d10] px-4 text-sm font-semibold text-white hover:bg-[#5a1419]">
                            Apply submission to member
                          </button>
                        </form>
                      )}
                    </div>
                    <details className="mt-3 border-t border-neutral-100 pt-3">
                      <summary className="cursor-pointer text-sm font-medium text-[#440d10]">View submitted details</summary>
                      <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        {Object.entries(details).map(([key, value]) => {
                          const label = key.replaceAll("_", " ");
                          const display =
                            key === "height_cm"
                              ? formatHeightCm(Number(value)) || String(value)
                              : String(value);
                          return (
                            <div key={key} className="min-w-0">
                              <dt className="text-xs capitalize text-neutral-500">{label}</dt>
                              <dd className="break-words text-neutral-800">{display}</dd>
                            </div>
                          );
                        })}
                      </dl>
                      {safePhotos.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-3 text-sm">
                          {safePhotos.map((photo, index) => (
                            <a key={photo.key} href={photo.url} target="_blank" rel="noreferrer" className="text-[#440d10] underline">
                              Open photo {index + 1}
                            </a>
                          ))}
                        </div>
                      )}
                    </details>
                  </>
                )}

                <a
                  className="mt-3 inline-block text-xs text-neutral-500 underline"
                  href={`https://zoujj.com/wp-admin/admin.php?page=zj-submissions&view=${row.submission_id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open WordPress submission #{row.submission_id}
                </a>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        {hasPrevious ? <Link href={pageUrl(page - 1)} className="text-[#440d10] underline">Newer submissions</Link> : <span />}
        <span className="text-neutral-500">Page {page + 1}</span>
        {hasNext ? <Link href={pageUrl(page + 1)} className="text-[#440d10] underline">Older submissions</Link> : <span />}
      </div>
    </section>
  );
}
