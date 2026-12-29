import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import Photo from "@/components/photo";
import { requireAdmin } from "@/lib/admin";
import { MAX_PHOTOS, signVariant } from "@/lib/photos";
import { adultCutoff, formatHeightCm, houseRequiredFor } from "@/lib/options";
import { createServiceClient } from "@/lib/supabase/service";
import { isBigPackageTier, PACKAGE_TIER_LABELS, type PackageTier } from "@/lib/payments";
import { formatPartnerPreferences } from "@/lib/partner-preferences";
import AdminPhotoUploader from "../../admin-photo-uploader";
import EditFullProfile from "../../edit-full-profile";
import {
  AdminRequestQueueButtons,
  AdminSendRequestForm,
  DeleteUserForm,
  ManagedPasswordForm,
  ModerateForm,
  ShortlistManager,
  StatusForm,
  TierFlagsForm,
  type CandidateOption,
  type ShortlistItem,
} from "../../forms";

export const instant = false;

type AdminStaff = {
  user_id: string;
  display_name: string;
  staff_code: string;
  mobile: string | null;
};

type Detail = {
  id: string;
  email: string;
  last_sign_in_at: string | null;
  profile: Record<string, string | number | boolean | null | AdminStaff>;
};

type ProfileCodeLog = {
  id: number;
  profile_code: string;
  event: string;
  actor_name: string | null;
  created_at: string;
};

type Req = {
  id: string;
  sender_id: string;
  sender_name: string;
  recipient_id: string;
  recipient_name: string;
  status: "pending" | "pending_admin" | "accepted" | "rejected" | "admin_rejected" | "closed";
  created_at: string;
  responded_at: string | null;
};

const REQ_STYLE: Record<Req["status"], string> = {
  pending_admin: "bg-purple-50 text-purple-700 border-purple-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  accepted: "bg-[#440D10]/10 text-[#440D10] border-[#440D10]/20",
  rejected: "bg-neutral-100 text-neutral-500 border-neutral-200",
  admin_rejected: "bg-red-50 text-red-700 border-red-200",
  closed: "bg-neutral-100 text-neutral-600 border-neutral-300",
};

function SectionHelp({ en, ur }: { en: string; ur: string }) {
  return (
    <p className="text-xs text-neutral-500 mt-0.5">
      {en}
      <span className="block text-neutral-400" lang="ur">{ur}</span>
    </p>
  );
}

export default async function AdminUser({ params }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await connection();
  const { supabase } = await requireAdmin();
  const [
    { data, error },
    { data: photos },
    { data: events },
    { data: requests },
    { data: shortlistRows },
    { data: sameTierPool },
    { data: allCandidatePool },
    { data: codeLogs },
  ] = await Promise.all([
    supabase.rpc("admin_user_detail", { p_id: id }),
    supabase.from("profile_photos").select("id, url, is_primary, moderation").eq("user_id", id).order("sort_order"),
    supabase.from("events").select("id, event_type, target_id, created_at").eq("user_id", id).order("id", { ascending: false }).limit(20),
    supabase.rpc("admin_list_requests", { p_user: id, p_status: null }),
    supabase.rpc("admin_list_shortlist", { p_managed_user: id }),
    supabase.rpc("admin_candidate_pool", { p_for_user: id, p_same_tier_only: true, p_limit: 150 }),
    supabase.rpc("admin_candidate_pool", { p_for_user: id, p_same_tier_only: false, p_limit: 200 }),
    supabase.rpc("admin_profile_code_logs", { p_profile: id }),
  ]);
  if (error) throw new Error(`Failed to load admin member detail: ${error.message}`);
  const d = (data as Detail[] | null)?.[0];
  if (!d) notFound();
  const p = d.profile;
  const signed = await signVariant(supabase, (photos ?? []).map((x) => x.url), "thumb");

  const packageTier = ((p.package_tier as PackageTier) || "free") as PackageTier;
  const isAdminManaged = Boolean(p.is_admin_managed);
  const isProfileLocked = Boolean(p.is_profile_locked);
  const isVisible = p.is_visible === false ? false : true;
  const canAdminSendOnBehalf = isBigPackageTier(packageTier) || isAdminManaged;
  const createdBy = (p.created_by_admin && typeof p.created_by_admin === "object"
    ? (p.created_by_admin as AdminStaff)
    : null);
  const managedCreatedAt = p.managed_created_at ? String(p.managed_created_at) : null;

  let blockCount = 0;
  try {
    const service = createServiceClient();
    const { count } = await service
      .from("blocks")
      .select("blocker_id", { count: "exact", head: true })
      .or(`blocker_id.eq.${id},blocked_id.eq.${id}`);
    blockCount = count ?? 0;
  } catch {
    // Service role not configured — skip the block check.
  }

  const visibilityReasons: string[] = [];
  if (String(p.role) !== "member") visibilityReasons.push(`Role is ${String(p.role)} — only member accounts appear in the directory.`);
  if (String(p.status) !== "active") visibilityReasons.push(`Account status is ${String(p.status)} — hidden from all members.`);
  if (p.is_complete !== true) visibilityReasons.push("Profile is incomplete — members cannot find or open it.");
  if (!p.gender) visibilityReasons.push("Gender is not set — absent from the default opposite-gender view and the gender filter.");
  if (!isVisible) visibilityReasons.push("“Show in directory” is off — hidden from the general directory.");
  if (blockCount > 0) visibilityReasons.push(`Blocked by ${blockCount} member(s) — hidden only from those members.`);
  const directoryVisible =
    String(p.role) === "member" &&
    String(p.status) === "active" &&
    p.is_complete === true &&
    Boolean(p.gender) &&
    isVisible;

  const photoItems = await Promise.all(
    (photos ?? []).map(async (ph) => {
      const s = signed.get(ph.url);
      return {
        id: ph.id,
        isPrimary: ph.is_primary,
        moderation: ph.moderation,
        webp: s?.webp ?? null,
        jpg: s?.jpg ?? null,
      };
    }),
  );

  const fields = [
    "full_name",
    "profile_code",
    "gender",
    "date_of_birth",
    "city",
    "area",
    "mobile",
    "login_email",
    "contact_email",
    "email",
    "marital_status",
    "marriage_timeline",
    "house_years",
    "city_years",
    "children_details",
    "children_count",
    "religion",
    "sect",
    "caste",
    "education",
    "profession",
    "height_cm",
    "package_tier",
    "is_admin_managed",
    "is_profile_locked",
    "is_visible",
    "is_complete",
    "role",
    "status",
    "suspended_reason",
    "created_at",
  ];

  const maxDob = adultCutoff();
  const houseRequired = houseRequiredFor(typeof p.created_at === "string" ? p.created_at : null);
  const partnerPreferenceLines = formatPartnerPreferences(p.partner_preferences);
  // Admin read view: show heights in feet/inches as well as cm.
  const displayField = (key: string) => {
    const value = p[key];
    if (value === null || value === "" || value === undefined) return "-";
    if (key === "height_cm") return formatHeightCm(value as string | number) || String(value);
    return String(value);
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/users" className="text-sm text-neutral-500 hover:text-[#440D10]">
        ← Members
      </Link>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold">{(p.full_name as string) || "-"}</h1>
            {p.profile_code && (
              <span className="text-xs font-mono font-bold rounded-full border border-[#440D10]/25 bg-[#440D10]/[0.06] text-[#440D10] px-2.5 py-0.5">
                {String(p.profile_code)}
              </span>
            )}
            <span className="text-xs font-semibold rounded-full bg-[#440D10]/10 text-[#440D10] px-2.5 py-0.5">
              {PACKAGE_TIER_LABELS[packageTier]}
            </span>
            {isAdminManaged && (
              <span className="text-xs font-semibold rounded-full bg-purple-100 text-purple-800 px-2.5 py-0.5">
                Admin-Managed
              </span>
            )}
            {isProfileLocked && (
              <span className="text-xs font-medium rounded-full bg-neutral-100 text-neutral-700 px-2.5 py-0.5">
                Locked
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mt-0.5">
            Login {d.email}
            {p.contact_email ? ` · Contact ${String(p.contact_email)}` : ""}
            {" · "}last sign-in {d.last_sign_in_at ? new Date(d.last_sign_in_at).toLocaleString("en-PK") : "never"}
          </p>
        </div>
        <span className={`text-xs rounded-full px-3 py-1 border ${p.status === "suspended" ? "bg-red-50 text-red-700 border-red-200" : "border-neutral-200"}`}>
          {String(p.status)}
        </span>
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-semibold text-sm">Directory visibility</h2>
          <span className={`text-xs font-semibold rounded-full px-2.5 py-0.5 border ${directoryVisible ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
            {directoryVisible ? "Visible" : "Not visible"}
          </span>
        </div>
        <p className="text-xs text-neutral-500 mt-0.5">
          Whether members can find and open this profile in the default member directory.
        </p>
        {visibilityReasons.length ? (
          <ul className="mt-2 text-xs text-neutral-600 list-disc pl-5 space-y-0.5">
            {visibilityReasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-neutral-600">All directory visibility conditions are met.</p>
        )}
      </section>

      {isAdminManaged && createdBy && (
        <section className="bg-white border border-[#440D10]/20 rounded-2xl p-5 shadow-sm">
          <h2 className="font-semibold text-sm text-[#440D10]">Created by / بنایا گیا</h2>
          <SectionHelp
            en="Which Zoujj advisor set up this managed profile (admin-only)."
            ur="کس ایڈوائزر نے یہ پروفائل بنائی (صرف ایڈمن دیکھ سکتے ہیں)۔"
          />
          <dl className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-neutral-400">Advisor name</dt>
              <dd className="font-medium">{createdBy.display_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-400">Staff ID</dt>
              <dd className="font-mono font-semibold text-[#440D10]">{createdBy.staff_code}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-400">Mobile</dt>
              <dd>{createdBy.mobile || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-400">Created</dt>
              <dd>{managedCreatedAt ? new Date(managedCreatedAt).toLocaleString("en-PK") : "—"}</dd>
            </div>
          </dl>
        </section>
      )}

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6">
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-semibold text-sm mb-3">Profile (Full Admin View)</h2>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {fields.map((k) => (
                <div key={k}>
                  <dt className="text-xs text-neutral-400">{k}</dt>
                  <dd className="break-words">{displayField(k)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Partner Preferences</h3>
              {partnerPreferenceLines.length > 0 ? (
                <ul className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-neutral-700">
                  {partnerPreferenceLines.map((line) => <li key={line}>{line}</li>)}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-neutral-400">-</p>
              )}
            </div>
            {(p.comments || p.bio) && (
              <p className="mt-4 text-sm text-neutral-600 whitespace-pre-line">{String(p.comments || p.bio)}</p>
            )}
          </section>

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-semibold text-sm">Profile code log</h2>
            <SectionHelp
              en="Every code assignment and PDF download for this profile."
              ur="اس پروفائل کے کوڈ اور PDF ڈاؤن لوڈ کا ریکارڈ۔"
            />
            {((codeLogs ?? []) as ProfileCodeLog[]).length > 0 ? (
              <ul className="mt-3 divide-y divide-neutral-100 text-xs">
                {((codeLogs ?? []) as ProfileCodeLog[]).map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#440D10]">{entry.profile_code}</span>
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                        {entry.event === "pdf_downloaded"
                          ? "PDF downloaded"
                          : entry.event === "code_assigned"
                            ? "Code assigned"
                            : entry.event}
                      </span>
                      <span className="text-neutral-500">{entry.actor_name || "System"}</span>
                    </span>
                    <span className="text-neutral-400">
                      {entry.created_at ? new Date(entry.created_at).toLocaleString("en-PK") : "-"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-neutral-400">No log entries yet.</p>
            )}
          </section>

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <details>
              <summary className="cursor-pointer text-sm font-semibold">
                Edit full profile / مکمل پروفائل میں ترمیم
              </summary>
              <SectionHelp
                en="Same fields as the member profile form (personal, background, family, contact, photo privacy). Nothing is emailed to the client."
                ur="ممبر کی پروفائل کے تمام فیلڈز — کوئی ای میل کلائنٹ کو نہیں جاتی۔"
              />
              <div className="mt-4">
                <EditFullProfile
                  id={id}
                  profile={p}
                  accountEmail={d.email}
                  photos={photoItems}
                  maxPhotos={MAX_PHOTOS}
                  maxDob={maxDob}
                  houseRequired={houseRequired}
                />
              </div>
            </details>
          </section>

          {isAdminManaged && (
            <section className="bg-white border border-[#440D10]/25 rounded-2xl p-6 shadow-sm space-y-3">
              <div>
                <h2 className="font-semibold text-sm text-[#440D10]">
                  Presentation Mode Shortlist ({((shortlistRows ?? []) as ShortlistItem[]).length})
                </h2>
                <SectionHelp
                  en="Profiles shown on the laptop when you open this client’s account for a meeting. Only shortlisted members appear."
                  ur="کلائنٹ میٹنگ میں لیپ ٹاپ پر صرف یہ منتخب پروفائلز دکھائی دیتی ہیں۔"
                />
              </div>
              <ShortlistManager
                managedUserId={id}
                shortlisted={(shortlistRows ?? []) as ShortlistItem[]}
                pool={(allCandidatePool ?? []) as CandidateOption[]}
              />
            </section>
          )}

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm space-y-3">
            <div>
              <h2 className="font-semibold text-sm">Photos</h2>
              <SectionHelp
                en="Moderate existing photos, or upload for managed profiles (same 3-photo limit)."
                ur="تصاویر منظور/ہٹائیں، یا منیجڈ پروفائل کے لیے اپ لوڈ کریں (زیادہ سے زیادہ ۳)۔"
              />
            </div>
            {(photos ?? []).length === 0 ? (
              <p className="text-sm text-neutral-400">No photos yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {(photos ?? []).map((ph) => {
                  const s = signed.get(ph.url);
                  return (
                    <div key={ph.id} className="space-y-1.5">
                      <Photo webp={s?.webp ?? null} jpg={s?.jpg ?? null} alt="" className="w-full aspect-square object-cover rounded-xl border border-neutral-200" />
                      <p className="text-[11px] text-neutral-500">
                        {ph.is_primary ? "primary · " : ""}
                        {ph.moderation}
                      </p>
                      <ModerateForm photoId={ph.id} canApprove={ph.moderation !== "approved"} />
                    </div>
                  );
                })}
              </div>
            )}
            {isAdminManaged && (
              <div className="pt-2 border-t border-neutral-100">
                <AdminPhotoUploader
                  userId={id}
                  photos={photoItems}
                  profession={typeof p.profession === "string" ? p.profession : null}
                />
              </div>
            )}
          </section>

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-semibold text-sm">Contact requests</h2>
            <SectionHelp
              en="Matchmaking requests this member sent or received, including admin-queued ones."
              ur="اس ممبر کی بھیجی/موصول درخواستیں (ایڈمن قطار سمیت)۔"
            />
            {((requests ?? []) as Req[]).length === 0 ? (
              <p className="text-sm text-neutral-400 mt-3">No requests sent or received.</p>
            ) : (
              <ul className="divide-y divide-neutral-100 text-sm mt-3">
                {((requests ?? []) as Req[]).map((r) => {
                  const sent = r.sender_id === id;
                  const otherId = sent ? r.recipient_id : r.sender_id;
                  const otherName = sent ? r.recipient_name : r.sender_name;
                  return (
                    <li key={r.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <span className="text-neutral-500">{sent ? "Sent to" : "Received from"} </span>
                        <Link href={`/admin/users/${otherId}`} className="font-medium text-[#440D10] hover:underline">
                          {otherName || "Unnamed"}
                        </Link>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          {new Date(r.created_at).toLocaleString("en-PK")}
                          {r.responded_at ? ` · decided ${new Date(r.responded_at).toLocaleString("en-PK")}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-medium border rounded-full px-2.5 py-1 ${REQ_STYLE[r.status]}`}>
                          {r.status === "accepted"
                            ? "Connected"
                            : r.status === "pending_admin"
                              ? "Awaiting Admin"
                              : r.status === "admin_rejected"
                                ? "Admin Rejected"
                                : r.status}
                        </span>
                        {r.status === "pending_admin" && <AdminRequestQueueButtons requestId={r.id} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-semibold text-sm">Recent activity</h2>
            <SectionHelp
              en="Audit trail of actions this account triggered (logins, requests, admin edits)."
              ur="اس اکاؤنٹ کی حالیہ سرگرمیوں کا ریکارڈ۔"
            />
            <ul className="text-xs space-y-1.5 text-neutral-600 mt-3">
              {(events ?? []).map((e) => (
                <li key={e.id}>
                  <span className="text-neutral-400">{new Date(e.created_at).toLocaleString("en-PK")}</span> · {e.event_type}
                </li>
              ))}
              {(events ?? []).length === 0 && <li className="text-neutral-400">No activity.</li>}
            </ul>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
            <h2 className="font-semibold text-sm mb-3">Package Tier &amp; Managed Flags</h2>
            <TierFlagsForm
              id={id}
              packageTier={packageTier}
              isAdminManaged={isAdminManaged}
              isProfileLocked={isProfileLocked}
              isVisible={isVisible}
            />
          </section>

          {canAdminSendOnBehalf && (
            <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
              <h2 className="font-semibold text-sm mb-2">Send Request on Behalf</h2>
              <AdminSendRequestForm
                senderId={id}
                senderTier={packageTier}
                candidates={(sameTierPool ?? []) as CandidateOption[]}
              />
            </section>
          )}

          {isAdminManaged && (
            <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
              <h2 className="font-semibold text-sm mb-2">
                Login for showing profiles to the client (on your laptop)
              </h2>
              <ManagedPasswordForm id={id} loginEmail={d.email} />
            </section>
          )}

          <section className="bg-white border border-red-200 rounded-2xl p-5 shadow-sm">
            <h2 className="font-semibold text-sm text-red-700">
              {p.status === "suspended" ? "Reinstate" : "Suspend member"} /{" "}
              {p.status === "suspended" ? "بحال" : "معطل"}
            </h2>
            <SectionHelp
              en="Blocks lounge access until reinstated. Does not delete data."
              ur="لاگ اِن بند کر دیتا ہے جب تک بحال نہ کیا جائے — ڈیٹا حذف نہیں ہوتا۔"
            />
            <div className="mt-3">
              <StatusForm id={id} suspended={p.status === "suspended"} />
            </div>
          </section>

          <section className="bg-red-50 border border-red-300 rounded-2xl p-5 shadow-sm">
            <h2 className="font-semibold text-sm text-red-800">Delete member / ممبر حذف کریں</h2>
            <SectionHelp
              en="Permanently removes the account, profile, photos and requests. Cannot be undone."
              ur="اکاؤنٹ، پروفائل، تصاویر اور درخواستیں مستقل طور پر ختم — واپس نہیں ہو سکتا۔"
            />
            <div className="mt-3">
              <DeleteUserForm id={id} />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
