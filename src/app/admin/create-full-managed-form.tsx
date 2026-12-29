"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SelectOther from "@/components/select-other";
import Spinner from "@/components/spinner";
import WhatsAppIntakePanel from "./whatsapp-intake";
import PartnerPreferencesFields from "@/components/partner-preferences-fields";
import { createFullManagedMember, saveFullCreateDraft, type AdminState } from "./actions";
import {
  CASTES,
  CHILDREN_COUNTS,
  CHILDREN_DETAILS,
  COMPLEXIONS,
  COUNTRIES,
  COUNTRY_SCOPES,
  displayMarital,
  EDUCATION,
  HEIGHTS,
  HOUSES,
  HOUSE_SIZES,
  INCOMES,
  MARITAL,
  MARRIAGE_TIMELINES,
  PHOTO_PRIVACY,
  PROFESSIONS,
  PROVINCE_CITIES,
  PROVINCES,
  ADMIN_RELATIONSHIPS,
  RELIGIONS,
  SECTS,
  SIBLING_COUNTS,
} from "@/lib/options";
import { MANAGED_PACKAGE_TIERS, PACKAGE_TIER_LABELS } from "@/lib/payments";

const input =
  "w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30";
const lbl = "block text-xs font-medium text-neutral-600 mb-1";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const ALL_CITIES = [...new Set(Object.values(PROVINCE_CITIES).flat())].sort();
const PARENT_BIRTH_CITIES = [...ALL_CITIES, "Other / Abroad"];

const showsChildren = (m: string) =>
  displayMarital(m) === "Second Marriage";
const hasKids = (c: string) => c.startsWith("Has Children");

function L({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <span className={lbl}>
      {children}
      {required ? <span className="text-red-600" aria-hidden> *</span> : null}
    </span>
  );
}

function Note({ s }: { s: AdminState }) {
  if (s.error) return <p className="text-sm text-red-600 mt-2">{s.error}</p>;
  if (s.ok) return <p className="text-sm text-emerald-700 mt-2">{s.ok}</p>;
  return null;
}

export default function CreateFullManagedMemberForm({
  initialPrefill,
  submissionId,
  submissionEmail,
}: {
  // Values prefilled from a popup submission (see websiteRegistrationPrefill).
  initialPrefill?: Record<string, string>;
  // When set, the created profile is linked back to this submission.
  submissionId?: number;
  submissionEmail?: string;
} = {}) {
  const start = initialPrefill ?? {};
  const [s, setS] = useState<AdminState>({});
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [basicErr, setBasicErr] = useState("");
  // Values imported from a pasted WhatsApp reply. `formKey` remounts the
  // uncontrolled inputs so their defaultValue picks up the new prefill.
  const [prefill, setPrefill] = useState<Record<string, string>>(start);
  const [formKey, setFormKey] = useState(0);

  // Step 1 - compact basics.
  const [fullName, setFullName] = useState(start.full_name ?? "");
  const [gender, setGender] = useState(start.gender ?? "");
  const [dobD, setDobD] = useState(start.date_of_birth?.split("-")[2] ?? "");
  const [dobM, setDobM] = useState(start.date_of_birth?.split("-")[1] ?? "");
  const [dobY, setDobY] = useState(start.date_of_birth?.split("-")[0] ?? "");
  // Approving a website submission defaults to Free: the client asked for
  // self-created leads to stay Free until they actually pay online.
  // Free is available on every admin create flow so the team can grant a free
  // package to deserving applicants (poor / no father or brother support).
  const tierOptions: string[] = ["free", ...MANAGED_PACKAGE_TIERS];
  const [tier, setTier] = useState<string>(submissionId !== undefined ? "free" : MANAGED_PACKAGE_TIERS[2]);

  // Step 2 - conditional reveals.
  const [marital, setMarital] = useState(displayMarital(start.marital_status ?? ""));
  const [childrenDetails, setChildrenDetails] = useState(start.children_details ?? "");
  const [religion, setReligion] = useState(start.religion ?? "");
  const [countryScope, setCountryScope] = useState(start.country_scope ?? "");
  const [province, setProvince] = useState(start.province ?? "");

  const dobDt = dobD && dobM && dobY ? new Date(+dobY, +dobM - 1, +dobD) : null;
  const dobReal =
    !!dobDt &&
    dobDt.getFullYear() === +dobY &&
    dobDt.getMonth() === +dobM - 1 &&
    dobDt.getDate() === +dobD;
  const dobIso = dobReal ? `${dobY}-${dobM}-${dobD}` : "";
  const yearOptions = useMemo(() => {
    const max = new Date().getFullYear() - 18;
    return Array.from({ length: max - 1940 + 1 }, (_, i) => String(max - i));
  }, []);

  // ---- Step-wise draft auto-save ---------------------------------------
  // Once step 1 is valid the profile is created as a hidden draft, so it shows
  // as Incomplete in Members and every later section autosaves into it. If the
  // connection drops, the admin can continue on this page or from Members.
  type DraftStatus = "idle" | "saving" | "saved" | "error" | "offline";
  const [draftId, setDraftId] = useState("");
  const draftIdRef = useRef("");
  const [draftStatus, setDraftStatus] = useState<DraftStatus>("idle");
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftBusy = useRef(false);
  const draftAgain = useRef(false);

  function buildDraftFd(): FormData | null {
    const form = formRef.current;
    if (!form) return null;
    const fd = new FormData(form);
    // Controlled step-1 fields: make sure the latest values are sent.
    fd.set("full_name", fullName);
    fd.set("gender", gender);
    fd.set("package_tier", tier);
    fd.set("date_of_birth", dobIso);
    fd.set("draft_id", draftIdRef.current);
    return fd;
  }

  async function saveDraft(): Promise<void> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setDraftStatus("offline");
      return;
    }
    if (draftBusy.current) {
      draftAgain.current = true;
      return;
    }
    const fd = buildDraftFd();
    if (!fd) return;
    draftBusy.current = true;
    setDraftStatus("saving");
    try {
      const res = await saveFullCreateDraft({}, fd);
      if (res?.error) {
        setDraftStatus("error");
      } else {
        if (res?.createdUserId && !draftIdRef.current) {
          draftIdRef.current = res.createdUserId;
          setDraftId(res.createdUserId);
        }
        setDraftStatus("saved");
      }
    } catch {
      setDraftStatus(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error");
    } finally {
      draftBusy.current = false;
      if (draftAgain.current) {
        draftAgain.current = false;
        void saveDraft();
      }
    }
  }

  function scheduleDraftSave() {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      void saveDraft();
    }, 800);
  }

  function touchDraft() {
    if (draftIdRef.current || step === 2) scheduleDraftSave();
  }

  useEffect(() => {
    const onOnline = () => {
      if (draftIdRef.current || step === 2) {
        setDraftStatus("idle");
        void saveDraft();
      }
    };
    const onOffline = () => {
      if (draftIdRef.current) setDraftStatus("offline");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  });

  useEffect(() => () => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    const fd = new FormData(e.currentTarget);
    fd.set("full_name", fullName);
    fd.set("gender", gender);
    fd.set("package_tier", tier);
    fd.set("date_of_birth", dobIso);
    if (draftIdRef.current) fd.set("draft_id", draftIdRef.current);
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setS({ error: "You are offline. Your draft is saved - reconnect and tap Save Profile again." });
      setDraftStatus("offline");
      return;
    }
    setS({});
    setPending(true);
    try {
      const res = await createFullManagedMember({}, fd);
      setS(res ?? {});
      if (res?.error) void saveDraft();
    } catch {
      setS({ error: "Connection lost. Earlier sections are saved as a draft - check your internet and tap Save Profile again." });
      setDraftStatus(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error");
      void saveDraft();
    } finally {
      setPending(false);
    }
  }

  function continueToFull() {
    if (!fullName.trim()) return setBasicErr("Full Name is required.");
    if (gender !== "male" && gender !== "female") return setBasicErr("Select Groom (Male) or Bride (Female).");
    if (!dobIso) return setBasicErr("Enter a valid Date of Birth (Day / Month / Year).");
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 18);
    if (new Date(dobIso) > cutoff) return setBasicErr("Member must be at least 18 years old.");
    setBasicErr("");
    setStep(2);
    window.scrollTo(0, 0);
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    void saveDraft();
  }

  function applyImported(values: Record<string, string>) {
    // Importing another person's reply starts a new draft instead of
    // overwriting the profile created earlier in this session.
    draftIdRef.current = "";
    setDraftId("");
    setDraftStatus("idle");
    setS({});
    setFullName(values.full_name ?? "");
    setGender(values.gender ?? "");
    const [y, m, d] = (values.date_of_birth ?? "").split("-");
    setDobY(y ?? "");
    setDobM(m ?? "");
    setDobD(d ?? "");
    setMarital(displayMarital(values.marital_status ?? ""));
    setChildrenDetails(values.children_details ?? "");
    setReligion(values.religion ?? "");
    setCountryScope(values.country_scope ?? "");
    setProvince(values.province ?? "");
    setBasicErr("");
    setStep(1);
    setPrefill(values);
    setFormKey((k) => k + 1);
  }

  if (s.createdUserId) {
    return (
      <div className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1">
          <p className="text-sm font-semibold text-emerald-900">{s.ok}</p>
          <p className="text-xs text-emerald-800">
            The profile is complete and saved. No email or OTP was sent to the client.
          </p>
        </div>
        <dl className="grid sm:grid-cols-2 gap-3 text-sm bg-neutral-50 border border-neutral-200 rounded-xl p-4">
          <div>
            <dt className="text-xs text-neutral-400">Laptop login email / لیپ ٹاپ لاگ اِن ای میل</dt>
            <dd className="font-mono font-semibold text-neutral-900 break-all mt-0.5">{s.loginEmail}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-400">Password (shown once) / پاس ورڈ (ایک بار)</dt>
            <dd className="font-mono font-semibold text-neutral-900 break-all mt-0.5">{s.tempPassword}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/admin/users/${s.createdUserId}`}
            className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] px-5 text-sm font-semibold text-white hover:bg-[#5a1419]"
          >
            Open Member →
          </Link>
          <Link
            href="/admin/users"
            className="inline-flex min-h-10 items-center rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Back to Members
          </Link>
          {submissionId !== undefined && (
            <Link
              href="/admin/popup-profiles"
              className="inline-flex min-h-10 items-center rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Back to popup profiles
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {submissionId !== undefined && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold text-sm">
            Popup submission #{submissionId} approved for review
            {submissionEmail ? <span className="font-normal"> ({submissionEmail})</span> : null}
          </p>
          <p className="mt-1">
            Fields below are prefilled from the submission. Check them, choose the package tier, then create the profile — the submission is marked as linked afterwards.
          </p>
        </div>
      )}
      <WhatsAppIntakePanel onParsed={applyImported} />
      {(draftId || draftStatus !== "idle") && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs">
          <span
            aria-live="polite"
            className={draftStatus === "error" ? "font-medium text-red-600" : draftStatus === "offline" ? "font-medium text-amber-700" : "text-neutral-600"}
          >
            {draftStatus === "saving" && "Saving draft..."}
            {draftStatus === "offline" && "You are offline. Draft will save when internet returns."}
            {draftStatus === "error" && "Draft not saved. Check your internet and try again."}
            {draftStatus === "saved" && "Draft saved. Profile shows as Incomplete in Members until you tap Save Profile."}
            {draftStatus === "idle" && draftId && "Draft saved as Incomplete in Members. You can continue later from Members > Incomplete."}
          </span>
          {draftStatus === "error" && (
            <button type="button" onClick={() => void saveDraft()} className="shrink-0 font-medium text-[#440D10] underline">
              Retry
            </button>
          )}
        </div>
      )}
      <form
        key={formKey}
        ref={formRef}
        onSubmit={handleSubmit}
        onChange={() => {
          if (step === 2 || draftIdRef.current) scheduleDraftSave();
        }}
        onKeyDown={(e) => {
          // Step 1 has no submit button; stop Enter from submitting the hidden full form.
          if (step === 1 && e.key === "Enter") e.preventDefault();
        }}
        className="space-y-5"
      >
      {submissionId !== undefined && <input type="hidden" name="submission_id" value={submissionId} />}
      {draftId && <input type="hidden" name="draft_id" value={draftId} />}
      {/* Step 1 - compact basics */}
      <div className={step === 1 ? "bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm space-y-5" : "hidden"}>
        <div className="rounded-xl border border-[#440D10]/20 bg-[#440D10]/[0.03] p-4 text-xs text-neutral-700 space-y-1">
          <p className="font-semibold text-[#440D10]">
            Create a full locked profile for a managed client
            <span className="font-normal text-neutral-600"> / مکمل مقفل پروفائل بنائیں</span>
          </p>
          <p>Start with the basics, then continue into the full profile form. No email, SMS, or OTP is sent.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block">
            <L required>Full Name / پورا نام</L>
            <input
              name="full_name"
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ahmed Raza"
              className={input}
            />
          </label>

          <label className="block">
            <L required>Package Tier / پیکج</L>
            <select name="package_tier" value={tier} onChange={(e) => setTier(e.target.value)} className={input}>
              {tierOptions.map((t) => (
                <option key={t} value={t}>{PACKAGE_TIER_LABELS[t as keyof typeof PACKAGE_TIER_LABELS]}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <L required>Gender / جنس</L>
            <select name="gender" value={gender} onChange={(e) => setGender(e.target.value)} className={input}>
              <option value="">Select…</option>
              <option value="male">Groom (Male)</option>
              <option value="female">Bride (Female)</option>
            </select>
          </label>

          <div>
            <L required>Date of Birth / تاریخ پیدائش</L>
            <div className="grid grid-cols-3 gap-2">
              <select aria-label="Day" value={dobD} onChange={(e) => setDobD(e.target.value)} className={input}>
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
                  <option key={d} value={d}>{+d}</option>
                ))}
              </select>
              <select aria-label="Month" value={dobM} onChange={(e) => setDobM(e.target.value)} className={input}>
                <option value="">Month</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>
                ))}
              </select>
              <select aria-label="Year" value={dobY} onChange={(e) => setDobY(e.target.value)} className={input}>
                <option value="">Year</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <input type="hidden" name="date_of_birth" value={dobIso} />
          </div>
        </div>

        {basicErr && <p className="text-sm text-red-600">{basicErr}</p>}

        <div className="flex items-center gap-3 pt-1 flex-wrap">
          <button
            type="button"
            onClick={continueToFull}
            className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-6 text-sm font-semibold text-white"
          >
            Continue to full profile →
          </button>
          <Link href="/admin/users/new" className="text-sm text-neutral-500 hover:text-neutral-800">
            Back
          </Link>
        </div>
      </div>

      {/* Step 2 - full profile fields */}
      <div className={step === 2 ? "bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm space-y-6" : "hidden"}>
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 text-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="font-semibold text-neutral-900">{fullName || "-"}</p>
              <p className="text-xs text-neutral-500">
                {gender === "male" ? "Groom (Male)" : gender === "female" ? "Bride (Female)" : "-"}
                {" · DOB "}{dobIso || "-"}
                {" · "}{PACKAGE_TIER_LABELS[tier as keyof typeof PACKAGE_TIER_LABELS]}
              </p>
            </div>
            <button type="button" onClick={() => setStep(1)} className="text-xs font-semibold text-[#440D10] hover:underline">
              Edit basics
            </button>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="font-semibold text-sm">Personal details</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L required>Relationship / رشتہ</L>
              <select name="relationship" defaultValue={prefill.relationship || "Myself"} required className={input}>
                <option value="">Select…</option>
                {ADMIN_RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>

            <label className="block">
              <L required>Marital Status / ازدواجی حیثیت</L>
              <select
                name="marital_status"
                value={marital}
                onChange={(e) => {
                  setMarital(e.target.value);
                  if (!showsChildren(e.target.value)) setChildrenDetails("");
                }}
                required
                className={input}
              >
                <option value="">Select…</option>
                {MARITAL.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>

          {showsChildren(marital) && (
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <L required>Children Details / بچوں کی تفصیل</L>
                <select
                  name="children_details"
                  value={childrenDetails}
                  onChange={(e) => setChildrenDetails(e.target.value)}
                  required
                  className={input}
                >
                  <option value="">Select…</option>
                  {CHILDREN_DETAILS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              {hasKids(childrenDetails) && (
                <label className="block">
                  <L required>Number of Children / بچوں کی تعداد</L>
                  <select name="children_count" defaultValue={prefill.children_count ?? ""} required className={input}>
                    <option value="">Select…</option>
                    {CHILDREN_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}

          <SelectOther name="marriage_timeline" label="Marriage Timeline / شادی کا ارادہ" required={submissionId === undefined} options={MARRIAGE_TIMELINES}
            defaultValue={prefill.marriage_timeline} otherLabel="When do you plan to marry? *" otherPlaceholder="e.g., within 3 years" />

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Height</L>
              <select name="height_cm" defaultValue={prefill.height_cm ?? ""} className={input}>
                <option value="">Select…</option>
                {HEIGHTS.map((h) => <option key={h.cm} value={h.cm}>{h.label}</option>)}
              </select>
            </label>
            <label className="block">
              <L>Complexion</L>
              <select name="complexion" defaultValue={prefill.complexion ?? ""} className={input}>
                <option value="">Select…</option>
                {COMPLEXIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
        </section>

        <section className="space-y-4 border-t border-neutral-100 pt-5">
          <h2 className="font-semibold text-sm">Background &amp; location</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L required>Religion / مذہب</L>
              <select name="religion" value={religion} onChange={(e) => setReligion(e.target.value)} required className={input}>
                <option value="">Select…</option>
                {RELIGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            {religion === "Islam" && (
              <SelectOther name="sect" label="Sect / مسلک" required options={SECTS} defaultValue={prefill.sect} onValueChange={touchDraft} />
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <SelectOther name="caste" label="Caste / ذات" options={CASTES} defaultValue={prefill.caste} searchable onValueChange={touchDraft} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <SelectOther name="education" label="Education / تعلیم" required options={EDUCATION}
              defaultValue={prefill.education} otherLabel="Please specify education *" otherPlaceholder="e.g., 5th class pass, religious school" onValueChange={touchDraft} />
            <SelectOther name="profession" label="Profession / پیشہ" required options={PROFESSIONS}
              defaultValue={prefill.profession} otherLabel="Please specify profession *" otherPlaceholder="e.g. Call Center / BPO Professional" onValueChange={touchDraft} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <SelectOther name="monthly_income" label="Monthly Income" options={INCOMES} defaultValue={prefill.monthly_income} onValueChange={touchDraft} />
            <label className="block">
              <L required>Country / ملک</L>
              <select name="country_scope" value={countryScope} onChange={(e) => setCountryScope(e.target.value)} required className={input}>
                <option value="">Select…</option>
                {COUNTRY_SCOPES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          {countryScope === "Pakistan" && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block">
                  <L required>Province / صوبہ</L>
                  <select
                    name="province"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    required
                    className={input}
                  >
                    <option value="">Select…</option>
                    {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <SelectOther
                  key={`home-city-${province}`}
                  name="home_city"
                  label="Home City / آبائی شہر"
                  required
                  searchable
                  options={PROVINCE_CITIES[province] ?? []}
                  defaultValue={province === (start.province ?? "") ? (start.home_city ?? "") : ""}
                  placeholder="Search home city..."
                  onValueChange={touchDraft}
                />
              </div>
              <SelectOther
                name="city"
                label="Current City / موجودہ شہر"
                required
                searchable
                options={ALL_CITIES}
                defaultValue={prefill.city ?? ""}
                placeholder="Search current city..."
                onValueChange={touchDraft}
              />
            </>
          )}

          {countryScope !== "" && countryScope !== "Pakistan" && (
            <>
              <SelectOther
                name="country"
                label="Overseas Country / بیرون ملک"
                required
                searchable
                options={COUNTRIES}
                defaultValue={prefill.country ?? ""}
                placeholder="Search country..."
                onValueChange={touchDraft}
              />
              <label className="block">
                <L required>Current City (abroad) / بیرون ملک شہر</L>
                <input name="current_city_abroad" maxLength={60} defaultValue={prefill.current_city_abroad ?? ""} placeholder="e.g. Dubai, London" required className={input} />
              </label>
            </>
          )}

          <label className="block sm:col-span-2">
            <L required>General Area / Location / علاقہ</L>
            <input name="area" maxLength={60} defaultValue={prefill.area ?? ""} placeholder="e.g. DHA Phase 6, Gulberg" required className={input} />
          </label>
        </section>

        <section className="space-y-4 border-t border-neutral-100 pt-5">
          <h2 className="font-semibold text-sm">Family &amp; Home</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <SelectOther name="house" label="House / گھر" required options={HOUSES} defaultValue={prefill.house ?? ""}
              otherLabel="Please specify house / رہائش" otherPlaceholder="e.g. Government Provided / Company Provided" otherRequired onValueChange={touchDraft} />
            <SelectOther name="house_size" label="House Size" required options={HOUSE_SIZES} defaultValue={prefill.house_size}
              otherLabel="Enter house size *" otherPlaceholder="e.g. 2, 2.5 or 4 marla" otherRequired onValueChange={touchDraft} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L required>Years at this address</L>
              <input name="house_years" type="number" min={0} max={100} defaultValue={prefill.house_years ?? ""} required={submissionId === undefined} placeholder="e.g., 5" className={input} />
            </label>
            <label className="block">
              <L required>Years in this city</L>
              <input name="city_years" type="number" min={0} max={100} defaultValue={prefill.city_years ?? ""} required={submissionId === undefined} placeholder="e.g., 8" className={input} />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Father Occupation</L>
              <input name="father_occupation" maxLength={60} defaultValue={prefill.father_occupation ?? ""} className={input} />
            </label>
            <label className="block">
              <L>Mother Occupation</L>
              <input name="mother_occupation" maxLength={60} defaultValue={prefill.mother_occupation ?? ""} className={input} />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <SelectOther name="father_birth_city" label="Father Birth City" required searchable options={PARENT_BIRTH_CITIES}
              defaultValue={prefill.father_birth_city ?? ""} placeholder="Search city..." onValueChange={touchDraft} />
            <SelectOther name="mother_birth_city" label="Mother Birth City" required searchable options={PARENT_BIRTH_CITIES}
              defaultValue={prefill.mother_birth_city ?? ""} placeholder="Search city..." onValueChange={touchDraft} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Brothers</L>
              <select
                name="brothers"
                defaultValue={prefill.brothers ?? ""}
                className={input}
              >
                <option value="">Select…</option>
                {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="block">
              <L>Sisters</L>
              <select name="sisters" defaultValue={prefill.sisters ?? ""} className={input}>
                <option value="">Select…</option>
                {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Married - Brothers</L>
              <select name="brothers_married" defaultValue={prefill.brothers_married ?? ""} className={input}>
                <option value="">Select…</option>
                {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="block">
              <L>Married - Sisters</L>
              <select name="sisters_married" defaultValue={prefill.sisters_married ?? ""} className={input}>
                <option value="">Select…</option>
                {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
        </section>

        <section className="space-y-4 border-t border-neutral-100 pt-5">
          <h2 className="font-semibold text-sm">Contact &amp; privacy</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Client Mobile (optional) / موبائل</L>
              <input name="mobile" inputMode="tel" maxLength={20} defaultValue={prefill.mobile ?? ""} placeholder="03001234567" className={input} />
            </label>
            <label className="block">
              <L>Client Contact Email (admin-only, optional)</L>
              <input name="contact_email" type="email" defaultValue={prefill.contact_email ?? ""} placeholder="never emailed automatically" className={input} />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <L>Disability / Health Issues (if any)</L>
              <select name="disability" defaultValue={prefill.disability ?? ""} className={input}>
                <option value="">Select…</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </label>
            <label className="block">
              <L>Define Disability / Health Issue</L>
              <input name="disability_details" maxLength={200} defaultValue={prefill.disability_details ?? ""} className={input} />
            </label>
          </div>

          <label className="block">
            <L>Photo Privacy</L>
            <select name="photo_privacy" defaultValue={prefill.photo_privacy || "Visible only after I accept a request"} className={input}>
              {PHOTO_PRIVACY.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>

          <label className="block">
            <L>Consultant Notes / Bio (optional)</L>
            <textarea name="comments" rows={2} maxLength={1000} defaultValue={prefill.comments ?? ""} className={input} />
          </label>

          <label className="block">
            <L>Presentation password (optional)</L>
            <input
              name="login_password"
              type="text"
              autoComplete="new-password"
              placeholder="Leave blank to auto-generate"
              className={input}
            />
          </label>

          <label className="flex items-start gap-2 text-xs text-neutral-700 cursor-pointer">
            <input type="checkbox" name="is_visible" defaultChecked={prefill.is_visible === "1"} className="mt-0.5 h-4 w-4 accent-[#440D10]" />
            <span>
              Show this profile in the general member directory
              <span className="text-neutral-500"> / عمومی ڈائریکٹری میں دکھائیں</span>
            </span>
          </label>
        </section>

        <section className="space-y-4 border-t border-neutral-100 pt-5">
          <h2 className="font-semibold text-sm">Partner Preferences</h2>
          <PartnerPreferencesFields defaults={prefill.partner_preferences} />
          <label className="block">
            <L>Additional Notes</L>
            <textarea name="requirements_text" rows={2} maxLength={300} placeholder="Any extra preference or note" defaultValue={prefill.requirements_text ?? ""} className={input} />
          </label>
        </section>

        <div className="flex items-center gap-3 pt-2 flex-wrap border-t border-neutral-100">
          <button
            disabled={pending}
            className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-6 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending && <Spinner />}Save Profile
          </button>
          <button type="button" onClick={() => setStep(1)} className="text-sm text-neutral-500 hover:text-neutral-800">
            Back to basics
          </button>
        </div>
        <Note s={s} />
      </div>
      </form>
    </div>
  );
}
