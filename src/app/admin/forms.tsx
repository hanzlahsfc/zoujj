"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import {
  addShortlistCandidate,
  createAdminRequest,
  deleteUser,
  moderatePhoto,
  removeShortlistCandidate,
  resetManagedPassword,
  reviewAdminRequest,
  reviewPayment,
  setStatus,
  setTierAndFlags,
  updateAdminIdentity,
  type AdminState,
} from "./actions";
import {
  isManagedPackageTier,
  MANAGED_PACKAGE_TIERS,
  PACKAGE_TIER_LABELS,
  PACKAGE_TIER_SHORT,
  type PackageTier,
} from "@/lib/payments";
import Spinner from "@/components/spinner";
import { QRCodeSVG } from "qrcode.react";

const input =
  "w-full border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30";

function Note({ s }: { s: AdminState }) {
  if (s.error) return <p className="text-xs text-red-600 mt-1.5">{s.error}</p>;
  if (s.ok) return <p className="text-xs text-emerald-700 mt-1.5">{s.ok}</p>;
  return null;
}

export type CandidateOption = {
  id: string;
  full_name: string | null;
  email: string;
  gender: string | null;
  city: string | null;
  package_tier: PackageTier;
  is_admin_managed: boolean;
};

export type ShortlistItem = {
  candidate_id: string;
  full_name: string | null;
  gender: string | null;
  city: string | null;
  package_tier: PackageTier;
  is_complete: boolean;
  note: string | null;
  created_at: string;
};

export function StatusForm({ id, suspended }: { id: string; suspended: boolean }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(setStatus, {});
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(e) => {
        if (suspended) return;
        const ok = window.confirm(
          "Suspend this member?\n\nThey will be signed out of the lounge and cannot log in until reinstated.\nکیا آپ اس ممبر کو معطل کرنا چاہتے ہیں؟ وہ لاگ اِن نہیں کر سکیں گے جب تک بحال نہ کیا جائے۔",
        );
        if (!ok) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={suspended ? "active" : "suspended"} />
      {!suspended && <input name="reason" placeholder="Reason (internal) / اندرونی وجہ" className={input} />}
      <button
        disabled={pending}
        className={`w-full rounded-lg py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
          suspended
            ? "bg-[#440D10] text-white hover:bg-[#5a1419]"
            : "bg-red-600 text-white hover:bg-red-700 border border-red-700"
        }`}
      >
        {pending && <Spinner />}
        {suspended ? "Reinstate member / بحال کریں" : "Suspend member / معطل کریں"}
      </button>
      <Note s={s} />
    </form>
  );
}

export function DeleteUserForm({ id }: { id: string }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(deleteUser, {});
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(e) => {
        const ok = window.confirm(
          "Permanently delete this member?\n\nThis removes the account, profile, photos, and requests. This cannot be undone.\nکیا آپ اس ممبر کو مستقل طور پر حذف کرنا چاہتے ہیں؟ یہ واپس نہیں ہو سکتا۔",
        );
        if (!ok) e.preventDefault();
      }}
    >
      <div className="flex gap-2 flex-col sm:flex-row">
        <input type="hidden" name="id" value={id} />
        <input
          name="confirm"
          placeholder="Type DELETE to confirm"
          required
          pattern="DELETE"
          className="flex-1 min-h-11 border border-red-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
        />
        <button
          disabled={pending}
          className="bg-red-700 hover:bg-red-800 text-white rounded-lg px-4 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {pending && <Spinner />}Delete forever
        </button>
      </div>
      <Note s={s} />
    </form>
  );
}

export function ModerateForm({ photoId, canApprove }: { photoId: string; canApprove: boolean }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(moderatePhoto, {});
  return (
    <form action={action}>
      <input type="hidden" name="photo" value={photoId} />
      <div className="flex gap-2">
        {canApprove && (
          <button
            name="approve"
            value="1"
            disabled={pending}
            className="flex-1 bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-1.5 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-60"
          >
            {pending && <Spinner />}Approve
          </button>
        )}
        <button
          name="approve"
          value="0"
          disabled={pending}
          className="flex-1 border border-red-200 rounded-lg py-1.5 text-xs text-red-600 hover:bg-red-50 inline-flex items-center justify-center gap-1 disabled:opacity-60"
        >
          {pending && <Spinner />}Remove
        </button>
      </div>
      <Note s={s} />
    </form>
  );
}

export function PaymentReviewForm({ txId }: { txId: string }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(reviewPayment, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="tx" value={txId} />
      <input name="note" placeholder="Note (shown to member if rejected)" className={input} />
      <div className="flex gap-2">
        <button
          name="approve"
          value="1"
          disabled={pending}
          className="flex-1 bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-2 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {pending && <Spinner />}Approve &amp; credit
        </button>
        <button
          name="approve"
          value="0"
          disabled={pending}
          className="flex-1 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg py-2 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {pending && <Spinner />}Reject
        </button>
      </div>
      <Note s={s} />
    </form>
  );
}

export function TierFlagsForm({
  id,
  packageTier,
  isAdminManaged,
  isProfileLocked,
  isVisible,
}: {
  id: string;
  packageTier: PackageTier;
  isAdminManaged: boolean;
  isProfileLocked: boolean;
  isVisible: boolean;
}) {
  const [s, action, pending] = useActionState<AdminState, FormData>(setTierAndFlags, {});
  const [managed, setManaged] = useState(isAdminManaged);
  const [locked, setLocked] = useState(isProfileLocked || isAdminManaged);
  const [visible, setVisible] = useState(isVisible);
  const [tier, setTier] = useState<PackageTier>(packageTier);

  // React resets the <form> the moment an action form is submitted, restoring
  // every uncontrolled field to its server-rendered default. The refreshed row
  // only arrives afterwards, so an uncontrolled <select> would snap back to the
  // old tier and look like the save was undone (a follow-up save would then
  // write the stale tier back). Drive every field from state and re-seed it from
  // the stored row after the action revalidates the page.
  useEffect(() => {
    const options = isAdminManaged
      ? (MANAGED_PACKAGE_TIERS as readonly PackageTier[])
      : (Object.keys(PACKAGE_TIER_LABELS) as PackageTier[]);
    setTier(options.includes(packageTier) ? packageTier : options[0]);
    setManaged(isAdminManaged);
    setLocked(isProfileLocked || isAdminManaged);
    setVisible(isVisible);
  }, [packageTier, isAdminManaged, isProfileLocked, isVisible]);

  const tierOptions = managed
    ? (MANAGED_PACKAGE_TIERS as readonly PackageTier[])
    : (Object.keys(PACKAGE_TIER_LABELS) as PackageTier[]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">Package Tier</label>
        <select
          name="package_tier"
          value={tier}
          onChange={(e) => setTier(e.target.value as PackageTier)}
          className={input}
        >
          {tierOptions.map((t) => (
            <option key={t} value={t}>
              {PACKAGE_TIER_LABELS[t]}
            </option>
          ))}
        </select>
        {managed && (
          <p className="mt-1 text-[11px] text-neutral-500">
            Managed profiles only allow the 25k, 50k, or Platinum 100k packages (Lahore Only).
          </p>
        )}
      </div>

      <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
        <input
          type="checkbox"
          name="is_admin_managed"
          checked={managed}
          onChange={(e) => {
            const on = e.target.checked;
            setManaged(on);
            if (on) {
              setLocked(true);
              // Managed profiles only accept 25k / 50k / 100k, so never carry a
              // Free/DIY selection into the managed option list.
              if (!isManagedPackageTier(tier)) setTier(MANAGED_PACKAGE_TIERS[0]);
            }
          }}
          className="mt-0.5 h-4 w-4 accent-[#440D10]"
        />
        <span>
          <strong className="block text-neutral-900">Admin-Managed Profile</strong>
          Suppresses all emails/SMS/WhatsApp to client; shows only shortlisted profiles when logged in.
        </span>
      </label>

      <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
        <input
          type="checkbox"
          name="is_profile_locked"
          checked={locked}
          disabled={managed}
          onChange={(e) => setLocked(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[#440D10]"
        />
        <span>
          <strong className="block text-neutral-900">Lock Profile Editing</strong>
          Client cannot edit profile fields, photos, or security settings.
        </span>
      </label>

      <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
        <input
          type="checkbox"
          name="is_visible"
          checked={visible}
          onChange={(e) => setVisible(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[#440D10]"
        />
        <span>
          <strong className="block text-neutral-900">Visible in General Directory</strong>
          Uncheck for private executive / home-visit profiles.
        </span>
      </label>

      <button
        disabled={pending}
        className="w-full bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-2 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {pending && <Spinner />}Save tier &amp; flags
      </button>
      <Note s={s} />
    </form>
  );
}

export function AdminSendRequestForm({
  senderId,
  senderTier,
  candidates,
}: {
  senderId: string;
  senderTier: PackageTier;
  candidates: CandidateOption[];
}) {
  const [s, action, pending] = useActionState<AdminState, FormData>(createAdminRequest, {});
  return (
    <form action={action} className="space-y-2.5">
      <input type="hidden" name="sender_id" value={senderId} />
      <p className="text-xs text-neutral-500">
        Same-tier + opposite-gender rules: showing complete opposite-gender members on{" "}
        <strong>{PACKAGE_TIER_LABELS[senderTier]}</strong>. Sender must already have answered all
        compatibility Q&amp;A (admins do not supply answers here).
      </p>
      {candidates.length > 0 ? (
        <select name="recipient_id" required defaultValue="" className={input}>
          <option value="" disabled>
            Select same-tier recipient…
          </option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name || c.email} ({c.gender || "-"} · {c.city || "-"})
            </option>
          ))}
        </select>
      ) : (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          No other active complete members are currently on {PACKAGE_TIER_SHORT[senderTier]}.
        </p>
      )}
      <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
        <input type="checkbox" name="deliver_now" className="h-4 w-4 accent-[#440D10]" />
        <span>Approve &amp; deliver straight to recipient (skip pending_admin queue)</span>
      </label>
      <button
        disabled={pending || candidates.length === 0}
        className="w-full bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-2 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {pending && <Spinner />}Send request on member&apos;s behalf
      </button>
      <Note s={s} />
    </form>
  );
}

export function AdminPairRequestForm({
  senders,
  allMembers,
}: {
  senders: CandidateOption[];
  allMembers: CandidateOption[];
}) {
  const [s, action, pending] = useActionState<AdminState, FormData>(createAdminRequest, {});
  const [selectedSender, setSelectedSender] = useState(senders[0]?.id ?? "");
  const senderObj = senders.find((x) => x.id === selectedSender);
  const matchingRecipients = senderObj
    ? allMembers.filter((m) => m.id !== senderObj.id && m.package_tier === senderObj.package_tier)
    : [];

  return (
    <form action={action} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">From (Big-Package / Managed)</label>
        <select
          name="sender_id"
          required
          value={selectedSender}
          onChange={(e) => setSelectedSender(e.target.value)}
          className={input}
        >
          {senders.length === 0 && <option value="">No big-package/managed members yet</option>}
          {senders.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name || u.email} [{PACKAGE_TIER_SHORT[u.package_tier]}]
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">To (Same Tier Only)</label>
        <select name="recipient_id" required defaultValue="" className={input}>
          <option value="" disabled>
            {matchingRecipients.length ? "Select recipient…" : "No same-tier members"}
          </option>
          {matchingRecipients.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name || u.email} ({u.gender || "-"} · {u.city || "-"})
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-2 text-xs text-neutral-700 pb-2 cursor-pointer">
        <input type="checkbox" name="deliver_now" className="h-4 w-4 accent-[#440D10]" />
        <span>Deliver immediately (approve now)</span>
      </label>
      <div>
        <button
          disabled={pending || !senderObj || matchingRecipients.length === 0}
          className="w-full bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-2 px-3 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {pending && <Spinner />}Create Request
        </button>
        <Note s={s} />
      </div>
    </form>
  );
}

export function AdminRequestQueueButtons({ requestId }: { requestId: string }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(reviewAdminRequest, {});
  return (
    <form action={action} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="request_id" value={requestId} />
      <div className="inline-flex gap-1.5">
        <button
          name="approve"
          value="1"
          disabled={pending}
          className="rounded-lg bg-[#440D10] hover:bg-[#5a1419] text-white px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-60"
        >
          {pending && <Spinner />}Approve
        </button>
        <button
          name="approve"
          value="0"
          disabled={pending}
          className="rounded-lg border border-red-200 text-red-600 hover:bg-red-50 px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-60"
        >
          Reject
        </button>
      </div>
      <Note s={s} />
    </form>
  );
}

export function ShortlistManager({
  managedUserId,
  shortlisted,
  pool,
}: {
  managedUserId: string;
  shortlisted: ShortlistItem[];
  pool: CandidateOption[];
}) {
  const [addState, addAction, adding] = useActionState<AdminState, FormData>(addShortlistCandidate, {});
  const [remState, remAction, removing] = useActionState<AdminState, FormData>(removeShortlistCandidate, {});

  const shortlistedIds = new Set(shortlisted.map((s) => s.candidate_id));
  const available = pool.filter((c) => !shortlistedIds.has(c.id));

  return (
    <div className="space-y-4">
      <form action={addAction} className="space-y-2">
        <input type="hidden" name="managed_user_id" value={managedUserId} />
        <select name="candidate_id" required defaultValue="" className={input}>
          <option value="" disabled>
            {available.length ? "Select a profile to shortlist…" : "All eligible profiles shortlisted"}
          </option>
          {available.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name || c.email} ({c.gender || "-"} · {c.city || "-"} · {PACKAGE_TIER_SHORT[c.package_tier]})
            </option>
          ))}
        </select>
        <input name="note" maxLength={200} placeholder="Consultant note (internal, optional)" className={input} />
        <button
          disabled={adding || available.length === 0}
          className="w-full bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg py-2 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {adding && <Spinner />}Add to Presentation Shortlist
        </button>
        <Note s={addState} />
      </form>

      {shortlisted.length === 0 ? (
        <p className="text-xs text-neutral-400">
          No profiles shortlisted yet. When this client&apos;s account is opened on a laptop, the directory will be empty until you shortlist profiles here.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-100 text-sm">
          {shortlisted.map((item) => (
            <li key={item.candidate_id} className="py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/admin/users/${item.candidate_id}`} className="font-medium text-[#440D10] hover:underline truncate block">
                  {item.full_name || "Member"}
                </Link>
                <p className="text-xs text-neutral-500">
                  {item.gender || "-"} · {item.city || "-"} · {PACKAGE_TIER_SHORT[item.package_tier]}
                  {item.note ? ` · "${item.note}"` : ""}
                </p>
              </div>
              <form action={remAction}>
                <input type="hidden" name="managed_user_id" value={managedUserId} />
                <input type="hidden" name="candidate_id" value={item.candidate_id} />
                <button
                  disabled={removing}
                  className="text-xs border border-red-200 text-red-600 hover:bg-red-50 rounded-lg px-2.5 py-1 disabled:opacity-50"
                >
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <Note s={remState} />
    </div>
  );
}

export function ManagedPasswordForm({ id, loginEmail }: { id: string; loginEmail: string }) {
  const [s, action, pending] = useActionState<AdminState, FormData>(resetManagedPassword, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <p className="text-xs text-neutral-500">
        Login for showing profiles to the client (on your laptop)
        <span className="block text-neutral-400 mt-0.5" lang="ur">کلائنٹ کو پروفائلز دکھانے کے لیے لاگ اِن</span>
      </p>
      <p className="text-xs text-neutral-500 break-all">
        Login email: <span className="font-mono text-neutral-800">{loginEmail}</span>
      </p>
      <input
        name="password"
        type="text"
        minLength={8}
        required
        autoComplete="new-password"
        placeholder="New password (min 8 characters)"
        className={`${input} min-h-11 w-full`}
      />
      <button
        disabled={pending}
        className="w-full min-h-11 border border-[#440D10]/30 text-[#440D10] rounded-lg py-2 text-sm font-medium hover:bg-[#440D10]/5 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {pending && <Spinner />}Set laptop password (no email)
      </button>
      <Note s={s} />
    </form>
  );
}

export function AdminIdentityForm({
  defaults,
}: {
  defaults: { display_name: string; staff_code: string; mobile: string };
}) {
  const [s, action, pending] = useActionState<AdminState, FormData>(updateAdminIdentity, {});
  return (
    <form action={action} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Display name / نام</span>
          <input name="display_name" required minLength={2} maxLength={80} defaultValue={defaults.display_name} className={input} />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Mobile / موبائل</span>
          <input name="mobile" defaultValue={defaults.mobile} placeholder="03001234567" className={input} />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Staff ID code / اسٹاف آئی ڈی</span>
          <input
            name="staff_code"
            defaultValue={defaults.staff_code}
            pattern="ZJ-ADM-[0-9]{4,}"
            placeholder="ZJ-ADM-0001"
            className={`${input} font-mono`}
          />
          <p className="mt-1 text-[11px] text-neutral-400">Format ZJ-ADM-0001. Editable by admins for ops.</p>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <div className="bg-white border border-neutral-200 rounded-xl p-3">
          <QRCodeSVG value={defaults.staff_code || "ZJ-ADM"} size={120} level="M" />
        </div>
        <div className="text-sm">
          <p className="text-xs text-neutral-400">Your staff code</p>
          <p className="font-mono font-semibold text-lg text-[#440D10]">{defaults.staff_code}</p>
          <p className="text-xs text-neutral-500 mt-1">QR encodes this code for quick scanning.</p>
        </div>
      </div>
      <button
        disabled={pending}
        className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending && <Spinner />}Save identity
      </button>
      <Note s={s} />
    </form>
  );
}
