"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createManagedMember, type AdminState } from "./actions";
import { restoreForm, snapshotForm, type FormSnapshot } from "@/lib/form-snapshot";
import AdminPhotoUploader from "./admin-photo-uploader";
import SelectOther from "@/components/select-other";
import {
  CASTES,
  CHILDREN_COUNTS,
  CHILDREN_DETAILS,
  COUNTRIES,
  COUNTRY_SCOPES,
  displayMarital,
  EDUCATION,
  HOUSES,
  isPhotoExemptProfession,
  MARITAL,
  PROFESSIONS,
  PROVINCE_CITIES,
  PROVINCES,
  ADMIN_RELATIONSHIPS,
  RELIGIONS,
  SECTS,
} from "@/lib/options";
import { MANAGED_PACKAGE_TIERS, PACKAGE_TIER_LABELS } from "@/lib/payments";
import Spinner from "@/components/spinner";

const input =
  "w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30";
const errInput = "border-red-400 focus:ring-red-200";
const lbl = "block text-xs font-medium text-neutral-600 mb-1";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const ALL_CITIES = [...new Set(Object.values(PROVINCE_CITIES).flat())].sort();
const REQUIRED_FLAG = "Required";

const showsChildren = (m: string) => displayMarital(m) === "Second Marriage";
const hasKids = (c: string) => c.startsWith("Has Children");

type FieldErr = Record<string, string>;

function ReqLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <span className={lbl}>
      {children}
      {required ? <span className="text-red-600" aria-hidden> *</span> : null}
    </span>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1 text-xs text-red-600">{msg === REQUIRED_FLAG ? "This field is required." : msg}</p>;
}

function Note({ s }: { s: AdminState }) {
  if (s.error) return <p className="text-sm text-red-600 mt-2">{s.error}</p>;
  if (s.ok) return <p className="text-sm text-emerald-700 mt-2">{s.ok}</p>;
  return null;
}

export default function CreateManagedMemberForm() {
  const [s, action, pending] = useActionState<AdminState, FormData>(createManagedMember, {});
  const formRef = useRef<HTMLFormElement>(null);
  const snapshotRef = useRef<FormSnapshot | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  // React 19 clears an action form on submit. If the server rejects it, put the
  // typed values back so the admin can fix one field instead of retyping all.
  useEffect(() => {
    if (s.error && snapshotRef.current && formRef.current) {
      restoreForm(formRef.current, snapshotRef.current);
    }
    if (s.createdUserId) snapshotRef.current = null;
  }, [s]);

  const [marital, setMarital] = useState<string>(MARITAL[0]);
  const [childrenDetails, setChildrenDetails] = useState("");
  const [religion, setReligion] = useState("Islam");
  const [profession, setProfession] = useState<string>(PROFESSIONS[0]);
  const [professionCustom, setProfessionCustom] = useState("");
  const [countryScope, setCountryScope] = useState<string>("Pakistan");
  const [province, setProvince] = useState("Punjab");
  const [homeCity, setHomeCity] = useState("Lahore");
  const [city, setCity] = useState("Lahore");
  const [overseasCountry, setOverseasCountry] = useState("");
  const [dobD, setDobD] = useState("");
  const [dobM, setDobM] = useState("");
  const [dobY, setDobY] = useState("");
  const [fieldErr, setFieldErr] = useState<FieldErr>({});
  const [summary, setSummary] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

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
  const homeCityOptions = PROVINCE_CITIES[province] ?? [];
  const professionIsOther = profession === "Other";
  const professionValue = professionIsOther ? professionCustom.trim() : profession;
  const photoExempt = isPhotoExemptProfession(professionValue);

  function validate(form: HTMLFormElement): FieldErr {
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const errs: FieldErr = {};
    const req: [string, string][] = [
      ["full_name", "Full Name"],
      ["package_tier", "Package Tier"],
      ["gender", "Gender"],
      ["date_of_birth", "Date of Birth"],
      ["marital_status", "Marital Status"],
      ["religion", "Religion"],
      ["education", "Education"],
      ["profession", "Profession"],
      ["country_scope", "Country"],
      ["area", "General Area / Location"],
      ["house", "House"],
    ];
    if (religion === "Islam") req.push(["sect", "Sect"]);
    if (showsChildren(marital)) req.push(["children_details", "Children Details"]);
    if (hasKids(childrenDetails)) req.push(["children_count", "Number of Children"]);
    if (countryScope === "Pakistan") {
      req.push(["province", "Province"], ["home_city", "Home City"], ["city", "Current City"]);
    } else {
      req.push(["country", "Overseas Country"], ["current_city_abroad", "Current City (abroad)"]);
    }

    for (const [k, label] of req) {
      if (!get(k)) errs[k] = `${label} is required.`;
    }
    if (get("date_of_birth") && !dobReal) {
      errs.date_of_birth = "Enter a valid Date of Birth (Day / Month / Year).";
    } else if (dobIso) {
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - 18);
      if (new Date(dobIso) > cutoff) errs.date_of_birth = "Member must be at least 18 years old.";
    }
    const mobile = get("mobile").replace(/[\s-]/g, "");
    if (mobile && !/^(03\d{9}|\+92\d{10}|\+\d{10,14})$/.test(mobile)) {
      errs.mobile = "Mobile must match 03XXXXXXXXX, +92..., or +<digits>.";
    }
    const pw = get("login_password");
    if (pw && pw.length < 8) errs.login_password = "Password must be at least 8 characters (or leave blank).";
    return errs;
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const errs = validate(form);
    if (Object.keys(errs).length) {
      e.preventDefault();
      setFieldErr(errs);
      const labels = Object.values(errs);
      setSummary(`Please fix ${labels.length} field(s): ${labels.slice(0, 4).join(" · ")}${labels.length > 4 ? "…" : ""}`);
      summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      const firstKey = Object.keys(errs)[0];
      const el = form.querySelector(`[name="${firstKey}"], [data-field="${firstKey}"]`) as HTMLElement | null;
      el?.focus?.();
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      return;
    }
    setFieldErr({});
    setSummary("");
    snapshotRef.current = snapshotForm(form);
  }

  if (s.createdUserId) {
    return (
      <div className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1">
          <p className="text-sm font-semibold text-emerald-900">{s.ok}</p>
          <p className="text-xs text-emerald-800">
            Save these laptop login details for client meetings. No email or OTP was sent to the client.
            / کلائنٹ میٹنگ کے لیے یہ لاگ اِن محفوظ کر لیں — کلائنٹ کو کوئی ای میل/او ٹی پی نہیں بھیجا گیا۔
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

        {!photoExempt && (
          <div className="border border-neutral-200 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-neutral-800">Photos / تصاویر (optional now)</h3>
            <p className="text-xs text-neutral-500">
              Upload up to 3 photos for this managed profile (same limits as members). You can also add them later on the member page.
            </p>
            <AdminPhotoUploader
              userId={s.createdUserId}
              initialFiles={pendingFiles}
              profession={professionValue}
            />
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Link
            href={`/admin/users/${s.createdUserId}`}
            className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] px-5 text-sm font-semibold text-white hover:bg-[#5a1419]"
          >
            Open Member &amp; Configure Shortlist →
          </Link>
          <Link
            href="/admin/users"
            className="inline-flex min-h-10 items-center rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Back to Members
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      noValidate
      onSubmit={onSubmit}
      className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm space-y-5"
    >
      <div className="rounded-xl border border-[#440D10]/20 bg-[#440D10]/[0.03] p-4 text-xs text-neutral-700 space-y-1">
        <p className="font-semibold text-[#440D10]">
          Create locked profile for home-visit / executive client
          <span className="font-normal text-neutral-600"> / گھر پر ملاقات یا ایگزیکٹو کلائنٹ کے لیے مقفل پروفائل</span>
        </p>
        <p>
          No email, SMS, or OTP is sent. Login uses an internal address for laptop presentation only.
        </p>
      </div>

      <div ref={summaryRef}>
        {summary && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {summary}
          </div>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <ReqLabel required>Full Name / پورا نام</ReqLabel>
          <input name="full_name" maxLength={80} placeholder="e.g. Ahmed Raza" className={`${input} ${fieldErr.full_name ? errInput : ""}`} />
          <FieldError msg={fieldErr.full_name} />
        </label>
        <label className="block">
          <ReqLabel required>Package Tier / پیکج</ReqLabel>
          <select name="package_tier" defaultValue="royal_100k" className={`${input} ${fieldErr.package_tier ? errInput : ""}`}>
            {(["free", ...MANAGED_PACKAGE_TIERS] as const).map((t) => (
              <option key={t} value={t}>{PACKAGE_TIER_LABELS[t]}</option>
            ))}
          </select>
          <FieldError msg={fieldErr.package_tier} />
        </label>

        <label className="block">
          <ReqLabel required>Gender / جنس</ReqLabel>
          <select name="gender" defaultValue="" className={`${input} ${fieldErr.gender ? errInput : ""}`}>
            <option value="" disabled>Select…</option>
            <option value="male">Groom (Male)</option>
            <option value="female">Bride (Female)</option>
          </select>
          <FieldError msg={fieldErr.gender} />
        </label>

        <div data-field="date_of_birth">
          <ReqLabel required>Date of Birth / تاریخ پیدائش</ReqLabel>
          <div className="grid grid-cols-3 gap-2">
            <select aria-label="Day" value={dobD} onChange={(e) => setDobD(e.target.value)} className={`${input} ${fieldErr.date_of_birth ? errInput : ""}`}>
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
          <FieldError msg={fieldErr.date_of_birth} />
        </div>

        <label className="block">
          <ReqLabel>Relationship / رشتہ</ReqLabel>
          <select name="relationship" defaultValue="Myself" className={input}>
            {ADMIN_RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>

        <label className="block">
          <ReqLabel required>Marital Status / ازدواجی حیثیت</ReqLabel>
          <select
            name="marital_status"
            value={marital}
            onChange={(e) => {
              setMarital(e.target.value);
              if (!showsChildren(e.target.value)) {
                setChildrenDetails("");
              }
            }}
            className={`${input} ${fieldErr.marital_status ? errInput : ""}`}
          >
            {MARITAL.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <FieldError msg={fieldErr.marital_status} />
        </label>

        {showsChildren(marital) && (
          <>
            <label className="block">
              <ReqLabel required>Children Details / بچوں کی تفصیل</ReqLabel>
              <select
                name="children_details"
                value={childrenDetails}
                onChange={(e) => setChildrenDetails(e.target.value)}
                className={`${input} ${fieldErr.children_details ? errInput : ""}`}
              >
                <option value="">Select…</option>
                {CHILDREN_DETAILS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <FieldError msg={fieldErr.children_details} />
            </label>
            {hasKids(childrenDetails) && (
              <label className="block">
                <ReqLabel required>Number of Children / بچوں کی تعداد</ReqLabel>
                <select name="children_count" defaultValue="" className={`${input} ${fieldErr.children_count ? errInput : ""}`}>
                  <option value="">Select…</option>
                  {CHILDREN_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <FieldError msg={fieldErr.children_count} />
              </label>
            )}
          </>
        )}

        <label className="block">
          <ReqLabel required>Religion / مذہب</ReqLabel>
          <select
            name="religion"
            value={religion}
            onChange={(e) => setReligion(e.target.value)}
            className={`${input} ${fieldErr.religion ? errInput : ""}`}
          >
            {RELIGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <FieldError msg={fieldErr.religion} />
        </label>

        {religion === "Islam" && (
          <label className="block">
            <ReqLabel required>Sect / مسلک</ReqLabel>
            <select name="sect" defaultValue={SECTS[0]} className={`${input} ${fieldErr.sect ? errInput : ""}`}>
              <option value="">Select…</option>
              {SECTS.map((s2) => <option key={s2} value={s2}>{s2}</option>)}
            </select>
            <FieldError msg={fieldErr.sect} />
          </label>
        )}

        <SelectOther name="caste" label="Caste (ذات)" options={CASTES} searchable placeholder="Select…" />

        <label className="block">
          <ReqLabel required>Education / تعلیم</ReqLabel>
          <select name="education" defaultValue="Masters" className={`${input} ${fieldErr.education ? errInput : ""}`}>
            {EDUCATION.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
          <FieldError msg={fieldErr.education} />
        </label>

        <div>
          <ReqLabel required>Profession / پیشہ</ReqLabel>
          <select
            value={profession}
            onChange={(e) => setProfession(e.target.value)}
            className={`${input} ${fieldErr.profession ? errInput : ""}`}
          >
            {PROFESSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <input type="hidden" name="profession" value={professionValue} />
          {professionIsOther && (
            <input
              value={professionCustom}
              onChange={(e) => setProfessionCustom(e.target.value)}
              maxLength={80}
              placeholder="e.g. Call Center / BPO Professional"
              className={`${input} mt-2 ${fieldErr.profession ? errInput : ""}`}
            />
          )}
          <FieldError msg={fieldErr.profession} />
        </div>

        <label className="block">
          <ReqLabel required>Country / ملک</ReqLabel>
          <select
            name="country_scope"
            value={countryScope}
            onChange={(e) => setCountryScope(e.target.value)}
            className={`${input} ${fieldErr.country_scope ? errInput : ""}`}
          >
            {COUNTRY_SCOPES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <FieldError msg={fieldErr.country_scope} />
        </label>

        {countryScope === "Pakistan" ? (
          <>
            <label className="block">
              <ReqLabel required>Province / صوبہ</ReqLabel>
              <select
                name="province"
                value={province}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setHomeCity("");
                }}
                className={`${input} ${fieldErr.province ? errInput : ""}`}
              >
                <option value="">Select…</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <FieldError msg={fieldErr.province} />
            </label>
            <label className="block">
              <ReqLabel required>Home City / آبائی شہر</ReqLabel>
              <select
                name="home_city"
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
                className={`${input} ${fieldErr.home_city ? errInput : ""}`}
              >
                <option value="">Select…</option>
                {homeCityOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <FieldError msg={fieldErr.home_city} />
            </label>
            <label className="block">
              <ReqLabel required>Current City / موجودہ شہر</ReqLabel>
              <select
                name="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={`${input} ${fieldErr.city ? errInput : ""}`}
              >
                <option value="">Select…</option>
                {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="Other">Other</option>
              </select>
              <FieldError msg={fieldErr.city} />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <ReqLabel required>Overseas Country / بیرون ملک</ReqLabel>
              <select
                name="country"
                value={overseasCountry}
                onChange={(e) => setOverseasCountry(e.target.value)}
                className={`${input} ${fieldErr.country ? errInput : ""}`}
              >
                <option value="">Select…</option>
                {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <FieldError msg={fieldErr.country} />
            </label>
            <label className="block sm:col-span-2">
              <ReqLabel required>Current City (abroad) / بیرون ملک شہر</ReqLabel>
              <input name="current_city_abroad" maxLength={60} placeholder="e.g. Dubai, London" className={`${input} ${fieldErr.current_city_abroad ? errInput : ""}`} />
              <FieldError msg={fieldErr.current_city_abroad} />
            </label>
          </>
        )}

        <label className="block">
          <ReqLabel required>General Area / Location / علاقہ</ReqLabel>
          <input name="area" maxLength={60} placeholder="e.g. DHA Phase 6, Gulberg" className={`${input} ${fieldErr.area ? errInput : ""}`} />
          <FieldError msg={fieldErr.area} />
        </label>

        <div className="block">
          <SelectOther name="house" label="House / گھر" required options={HOUSES} placeholder="Select."
            otherLabel="Please specify house / رہائش" otherPlaceholder="e.g. Government Provided / Company Provided" otherRequired />
          <FieldError msg={fieldErr.house} />
        </div>

        <label className="block">
          <ReqLabel>Client Mobile (admin-only, optional) / موبائل</ReqLabel>
          <input name="mobile" placeholder="03001234567 (never texted automatically)" className={`${input} ${fieldErr.mobile ? errInput : ""}`} />
          <FieldError msg={fieldErr.mobile} />
        </label>
        <label className="block">
          <ReqLabel>Client Contact Email (admin-only, optional)</ReqLabel>
          <input name="contact_email" type="email" placeholder="never emailed automatically" className={input} />
        </label>
      </div>

      <label className="block">
        <ReqLabel>Consultant Notes / Bio (optional)</ReqLabel>
        <textarea name="comments" rows={2} maxLength={1000} className={input} />
      </label>

      {/* Photos before create — queued and uploaded after success */}
      <div className="border border-neutral-100 rounded-xl p-4 space-y-2">
        <h3 className="text-sm font-semibold text-neutral-800">Photos / تصاویر</h3>
        {photoExempt ? (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Photos not required for this profession / اس پیشے کے لیے تصاویر درکار نہیں۔
            For the safety of our institutions and personnel, Zoujj does not collect photos for Armed Forces / Law Enforcement or Aviation Professional.
          </p>
        ) : (
          <>
            <p className="text-xs text-neutral-500">
              Optional: pick up to 3 photos now. They upload after the profile is created (same compression/limits as members).
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
              className={input}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 3);
                setPendingFiles(files);
              }}
            />
            {pendingFiles.length > 0 && (
              <p className="text-xs text-neutral-600">{pendingFiles.length} photo(s) ready to upload after create.</p>
            )}
          </>
        )}
      </div>

      <div className="border-t border-neutral-100 pt-4 space-y-3">
        <div>
          <p className="text-sm font-semibold text-neutral-800">
            Login for showing profiles to the client (on your laptop)
          </p>
          <p className="text-xs text-neutral-500 mt-0.5" lang="ur">
            کلائنٹ کو پروفائلز دکھانے کے لیے لاگ اِن (آپ کے لیپ ٹاپ پر)
          </p>
          <p className="text-xs text-neutral-500 mt-2">
            Leave the password empty and the system will create a strong one for you (min 8 characters if you type one).
            / پاس ورڈ خالی چھوڑیں تو سسٹم مضبوط پاس ورڈ خود بنا دے گا (اگر لکھیں تو کم از کم ۸ حروف)۔
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block sm:col-span-2">
            <ReqLabel>Presentation password (optional)</ReqLabel>
            <input
              name="login_password"
              type="text"
              autoComplete="new-password"
              placeholder="Leave blank to auto-generate"
              className={`${input} w-full min-h-11 ${fieldErr.login_password ? errInput : ""}`}
            />
            <FieldError msg={fieldErr.login_password} />
          </label>
        </div>
        <label className="flex items-start gap-2 text-xs text-neutral-700 cursor-pointer">
          <input type="checkbox" name="is_visible" className="mt-0.5 h-4 w-4 accent-[#440D10]" />
          <span>
            Show this profile in the general member directory
            <span className="text-neutral-500"> / عمومی ڈائریکٹری میں دکھائیں (unchecked = private executive)</span>
          </span>
        </label>
      </div>

      <div className="flex items-center gap-3 pt-2 flex-wrap">
        <button
          disabled={pending}
          className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-6 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending && <Spinner />}Create Locked Managed Profile
        </button>
        <Link href="/admin/users" className="text-sm text-neutral-500 hover:text-neutral-800">
          Cancel
        </Link>
      </div>
      <Note s={s} />
    </form>
  );
}
