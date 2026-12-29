"use client";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { safeRedirectPath } from "@/lib/redirect";
import { trackMetaEvent } from "@/lib/meta-pixel";
import SelectOther from "@/components/select-other";
import PartnerPreferencesFields from "@/components/partner-preferences-fields";
import { formatPartnerPreferences } from "@/lib/partner-preferences";
import { CASTES, CHILDREN_COUNTS, CHILDREN_DETAILS, COMPLEXIONS, COUNTRIES, COUNTRY_SCOPES, displayMarital, EDUCATION, HEIGHTS, HOUSES, HOUSE_SIZES, INCOMES, isPhotoExemptProfession, MARRIAGE_TIMELINES, MARITAL, PHOTO_PRIVACY, PROFESSIONS, PROVINCE_CITIES, PROVINCES, ADMIN_RELATIONSHIPS, RELATIONSHIPS, RELIGIONS, SECTS, SIBLING_COUNTS } from "@/lib/options";
import { OFFICIAL_WHATSAPP_NUMBER } from "@/lib/matchmaking";
import { saveProfile, saveQuickStart, type SaveState } from "./actions";
import { combineProfileComments, splitProfileComments } from "@/lib/profile-text";
import PhotoManager from "./photo-manager";

type P = Record<string, string | number | null | undefined>;
type PhotoItem = { id: string; isPrimary: boolean; moderation?: string; webp: string | null; jpg: string | null };
type Vals = Record<string, string>;
// Admin edits reuse this form with their own server action.
type SaveFn = (prev: SaveState, form: FormData) => Promise<SaveState>;
// Part i (0=year,1=month,2=day) of a stored YYYY-MM-DD value, or "".
const v0 = (dob: P[string], i: number) => (typeof dob === "string" ? dob.split("-")[i] ?? "" : "");
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const SPRING = "cubic-bezier(0.32, 0.72, 0, 1)";
const DURATION = 350; // ms - matches .wiz-* animation classes in globals.css
const STEP_COUNT = 6; // step indexes incl. the done screen (welcome = step 0)
const DISPLAY_STEPS = 5; // field steps shown as "N of 5" in the header
const LAST_FIELD_STEP = 5;

const input =
  "mt-1.5 w-full min-h-11 border border-neutral-200 rounded-xl px-4 py-3 text-base bg-white outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
const lbl = "text-[13px] font-medium text-neutral-600";
const hint = "mt-1.5 text-xs text-neutral-400";
const errInput = "border-red-400 focus:border-red-500 focus:ring-red-100";
// DOB selects: `input` without the top margin, tighter padding for 3-up.
const dobSel =
  "w-full min-h-11 min-w-0 border border-neutral-200 rounded-xl px-2 py-3 text-[12px] bg-white outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
// Two-column field row - matches the original form's side-by-side layout.
// Each pair gets its own row so conditional fields can't shift later pairs.
// Single column on very small phones.
const grid2 = "grid grid-cols-1 min-[360px]:grid-cols-2 gap-x-4 gap-y-4";

const AREA_RE = /^[a-zA-Z0-9\s\-\/,.()&'\u0600-\u06FF]+$/;
const MOBILE_RE = /^(03\d{9}|\+92\d{10}|\+\d{10,14})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// fieldErr sentinel for "required but empty" - distinct from format messages.
const REQUIRED_FLAG = "Required";

// Children row shows for Second Marriage (old widow/divorced/separated labels
// are normalised to Second Marriage too).
const showsChildren = (m: string) => displayMarital(m) === "Second Marriage";
const hasKids = (c: string) => c.startsWith("Has Children");
const isPakistan = (v: Vals) => v.country_scope === "Pakistan";
// "Current City" options: every city from every province, deduped, sorted, plus Other/Abroad.
const ALL_CITIES = [...new Set(Object.values(PROVINCE_CITIES).flat())].sort();
const PARENT_BIRTH_CITIES = [...ALL_CITIES, "Other / Abroad"];
const capitalize = (e: React.FocusEvent<HTMLInputElement>) => {
  e.target.value = e.target.value.replace(/\b\w/g, (c) => c.toUpperCase());
};

// Required fields per step: [field key, human label]. Drives the Continue
// gate and the "Missing: …" inline error + red highlight on blocked taps.
// Conditional fields are added from the current values - mirroring the
// original form's dependent reveals.
function requiredFor(n: number, vals: Vals): [key: string, label: string][] {
  const list: [string, string][] = [];
  if (n === 1) {
    list.push(
      ["relationship", "Relationship"],
      ["marital_status", "Marital Status"],
      ["marriage_timeline", "Marriage Timeline"],
      ["full_name", "Name"],
      ["gender", "Gender"],
      ["date_of_birth", "Date of Birth"],
    );
    if (showsChildren(vals.marital_status)) list.push(["children_details", "Children Details"]);
    if (hasKids(vals.children_details ?? "")) list.push(["children_count", "Number of Children"]);
  }
  if (n === 2) {
    list.push(["religion", "Religion"], ["education", "Education"], ["profession", "Profession"], ["country_scope", "Country"]);
    if (vals.religion === "Islam") list.push(["sect", "Sect"]);
    if (isPakistan(vals)) {
      list.push(["province", "Province"], ["home_city", "Home City"], ["city", "Current City"]);
    }
    if (vals.country_scope?.startsWith("Overseas")) {
      list.push(["country", "Overseas Countries"], ["current_city_abroad", "Current City (abroad)"]);
    }
    list.push(["area", "Location"]);
  }
  if (n === 3) {
    list.push(["house", "House"], ["house_size", "House Size"], ["house_years", "Years at this address"], ["city_years", "Years in this city"]);
    list.push(["father_birth_city", "Father Birth City"], ["mother_birth_city", "Mother Birth City"]);
    if (+vals.brothers > 0) list.push(["brothers_married", "Married - Brothers"]);
    if (+vals.sisters > 0) list.push(["sisters_married", "Married - Sisters"]);
  }
  if (n === 4) {
    list.push(["mobile", "WhatsApp / Number"], ["email", "Email"]);
    if (vals.disability === "Yes") list.push(["disability_details", "Define Disability / Health Issue"]);
  }
  return list;
}

// Validation for one wizard step. Module-level so the first step with a missing
// or invalid answer can be computed before the wizard mounts (resume a draft).
function stepProblem(n: number, vals: Vals): string | null {
  switch (n) {
    case 1: {
      const missing = requiredFor(1, vals).filter(([k]) => !vals[k]?.trim()).map(([, l]) => l);
      if (missing.length) return `Missing: ${missing.join(", ")}`;
      const dob = new Date(vals.date_of_birth);
      if (isNaN(dob.getTime())) return "Enter a valid date of birth.";
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - 18);
      if (dob > cutoff) return "You must be at least 18 years old to create a profile.";
      const relationship = vals.relationship;
      const gender = vals.gender;
      if (relationship === "My Son" || relationship === "My Brother") {
        if (gender !== "male") return "My Son / My Brother must be Groom (Male).";
      } else if (relationship === "My Daughter" || relationship === "My Sister") {
        if (gender !== "female") return "My Daughter / My Sister must be Bride (Female).";
      }
      return null;
    }
    case 2: {
      const missing = requiredFor(2, vals).filter(([k]) => !vals[k]?.trim()).map(([, l]) => l);
      if (missing.length) return `Missing: ${missing.join(", ")}`;
      if (vals.area && !AREA_RE.test(vals.area)) return "Location may only contain letters, numbers, spaces, hyphens, slashes, commas, dots, and Urdu text.";
      return null;
    }
    case 3: {
      const missing = requiredFor(3, vals).filter(([k]) => !vals[k]?.trim()).map(([, l]) => l);
      if (missing.length) return `Missing: ${missing.join(", ")}`;
      if (+vals.brothers > 0 && +vals.brothers_married > +vals.brothers) return "Brothers Married cannot exceed total Brothers.";
      if (+vals.sisters > 0 && +vals.sisters_married > +vals.sisters) return "Sisters Married cannot exceed total Sisters.";
      return null;
    }
    case 4: {
      const missing = requiredFor(4, vals).filter(([k]) => !vals[k]?.trim()).map(([, l]) => l);
      if (missing.length) return `Missing: ${missing.join(", ")}`;
      const mobile = vals.mobile.replace(/[\s-]/g, "");
      if (!MOBILE_RE.test(mobile)) return "Enter a valid Pakistani number (03XXXXXXXXX or +92...) or international number (+<digits>).";
      if (!EMAIL_RE.test(vals.email)) return "Enter a valid email address.";
      return null;
    }
    case 5:
      return null;
    default:
      return null;
  }
}

function firstStepToResume(vals: Vals): number {
  for (const n of [1, 2, 3, 4]) {
    if (stepProblem(n, vals)) return n;
  }
  return 1;
}

// Seed the wizard values from the stored profile row.
function seedValues(profile: P, accountEmail: string): Vals {
  const seed: Vals = {};
  for (const [k, val] of Object.entries(profile)) seed[k] = val == null ? "" : String(val);
  // The original form's "Country" field is a Pakistan/Overseas switch; the
  // overseas pick is stored in `country`. Re-derive the switch on edit.
  seed.country_scope = profile.country == null ? "" : profile.country === "Pakistan" ? "Pakistan" : "Overseas / International";
  if (!seed.email) seed.email = accountEmail;
  // Older profiles stored about + requirements together in `comments`; the
  // editor shows them as two fields.
  const split = splitProfileComments(seed.comments);
  seed.comments = split.about;
  seed.requirements_text = split.requirements;
  return seed;
}

// True when the row already holds wizard answers (quick-start name/number or a
// saved draft), so a returning member continues at the first incomplete step.
function hasDraftData(profile: P): boolean {
  const keys = ["relationship", "marital_status", "marriage_timeline", "gender", "date_of_birth", "religion", "sect", "caste", "education", "profession", "country", "province", "home_city", "city", "current_city_abroad", "area", "house", "house_size", "mobile", "children_details", "height_cm", "brothers", "sisters"];
  return keys.some((k) => {
    const val = profile[k];
    return typeof val === "string" ? val.trim().length > 0 : val != null && String(val) !== "";
  });
}

function StepHeader({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-[15px] text-neutral-500">{sub}</p>
    </div>
  );
}

function years(dob: string) {
  const d = new Date(dob);
  return isNaN(d.getTime()) ? null : Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
}

const genderLabel = (g: string) => (g === "male" ? "Groom (Male)" : g === "female" ? "Bride (Female)" : "");
const heightLabel = (cm: string) => {
  const h = HEIGHTS.find((x) => String(x.cm) === cm);
  return h ? h.label : cm ? `${cm} cm` : "";
};
const yrsLabel = (n: string | undefined) => {
  const v = Number(n);
  return n && Number.isFinite(v) ? `${v} year${v === 1 ? "" : "s"}` : "";
};

function ProfileView({ values, photos, onEdit, locked = false, partnerPrefs = [] }: { values: Vals; photos: PhotoItem[]; onEdit: () => void; locked?: boolean; partnerPrefs?: string[] }) {
  const primary = photos.find((p) => p.isPrimary) ?? photos[0];
  const age = values.date_of_birth ? years(values.date_of_birth) : null;
  const overseas = values.country && values.country !== "Pakistan";
  const location = [values.area, values.city, overseas ? values.country : ""].filter(Boolean).join(", ");
  const chips = [
    age != null ? `${age} yrs` : "",
    displayMarital(values.marital_status),
    values.city,
    values.profession,
  ].filter(Boolean) as string[];

  const rawSections: { title: string; rows: [string, string][] }[] = [
    {
      title: "Personal",
      rows: [
        ["Profile code", values.profile_code || ""],
        ["Relationship", values.relationship || ""],
        ["Gender", genderLabel(values.gender)],
        ["Marital Status", displayMarital(values.marital_status)],
        ["Marriage Timeline", values.marriage_timeline || ""],
        ["Children Details", [
          values.children_details || "",
          values.children_count ? `${values.children_count} child${values.children_count === "1" ? "" : "ren"}` : "",
        ].filter(Boolean).join(" · ")],
        ["Height", heightLabel(values.height_cm)],
        ["Complexion", values.complexion === "Dusk / سانولا" ? "Dusky / سانولا" : values.complexion || ""],
        ["Disability / Health Issues (if any)", [values.disability, values.disability_details].filter(Boolean).join(" - ")],
      ],
    },
    {
      title: "Background & Location",
      rows: [
        ["Religion / Sect", [values.religion, values.sect].filter(Boolean).join(" / ")],
        ["Caste", values.caste || ""],
        ["Education", values.education || ""],
        ["Profession", values.profession || ""],
        ["Monthly Income", values.monthly_income || ""],
        ["Location", [values.area, values.current_city_abroad || values.city, values.province, overseas ? values.country : ""].filter(Boolean).join(", ")],
        ["Home City", values.home_city || ""],
        ["Current City", values.current_city_abroad || values.city || ""],
        ["House", [values.house, values.house_size].filter(Boolean).join(" · ")],
        ["Years at this address", yrsLabel(values.house_years)],
        ["Years in this city", yrsLabel(values.city_years)],
      ],
    },
    {
      title: "Family",
      rows: [
        ["Father Occupation", values.father_occupation || ""],
        ["Mother Occupation", values.mother_occupation || ""],
        ["Father Birth City", values.father_birth_city || ""],
        ["Mother Birth City", values.mother_birth_city || ""],
        ["Brother's / Sister's", [
          values.brothers ? `${values.brothers} brother${values.brothers === "1" ? "" : "s"}` : "",
          values.sisters ? `${values.sisters} sister${values.sisters === "1" ? "" : "s"}` : "",
        ].filter(Boolean).join(" · ")],
        ...(values.brothers || values.sisters ? [["Married", [
          values.brothers ? `${values.brothers_married || "0"} Brothers` : "",
          values.sisters ? `${values.sisters_married || "0"} Sisters` : "",
        ].filter(Boolean).join(" · ")] as [string, string]] : []),
      ],
    },
    {
      title: "Contact & Privacy",
      rows: [
        ["Mobile", values.mobile || ""],
        ["Email", values.email || ""],
        ["Photo Privacy", values.photo_privacy || ""],
      ],
    },
  ];
  const sections = rawSections
    .map((s) => ({ ...s, rows: s.rows.filter(([, v]) => v !== "") }))
    .filter((s) => s.rows.length > 0);

  return (
    <div className="space-y-4">
      {/* Hero card */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="h-28 bg-gradient-to-br from-[#440d10] to-[#7a2230]" />
        <div className="px-5 sm:px-6 pb-5 -mt-12">
          <div className="flex items-end justify-between gap-3">
            <div className="h-24 w-24 rounded-full overflow-hidden border-4 border-white bg-[#440d10] grid place-items-center text-white text-3xl font-semibold shadow-md shrink-0">
              {primary?.jpg || primary?.webp ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={primary.webp ?? primary.jpg ?? ""} alt="" className="h-full w-full object-cover" />
              ) : (
                (values.full_name?.trim()[0] || "M").toUpperCase()
              )}
            </div>
            {locked ? (
              <span className="shrink-0 min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-neutral-100 border border-neutral-200 px-4 text-xs font-semibold text-neutral-600">
                Managed by ZOUJJ
              </span>
            ) : (
              <button
                type="button"
                onClick={() => { navigator.vibrate?.(8); onEdit(); }}
                className="shrink-0 min-h-11 inline-flex items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition-all active:scale-[0.97] hover:bg-brand/90"
              >
                Edit profile
              </button>
            )}
          </div>
          <div className="mt-3">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
              {values.full_name || "Your profile"}
            </h1>
            {location && <p className="mt-0.5 text-[15px] text-neutral-500">{location}</p>}
            {chips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {chips.map((c) => (
                  <span key={c} className="text-xs font-medium bg-[#440d10]/10 text-[#440d10] rounded-full px-3 py-1">{c}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Comments */}
      {values.comments || values.requirements_text ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm">
          {values.comments ? (
            <>
              <h2 className="text-[15px] font-semibold">About me</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-neutral-600 whitespace-pre-line">{values.comments}</p>
            </>
          ) : null}
          {values.requirements_text ? (
            <div className={values.comments ? "mt-4 border-t border-neutral-100 pt-4" : ""}>
              <h2 className="text-[15px] font-semibold">Partner requirements</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-neutral-600 whitespace-pre-line">{values.requirements_text}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {partnerPrefs.length > 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm">
          <h2 className="text-[15px] font-semibold">Partner preferences</h2>
          <ul className="mt-2 space-y-1 text-[14px] leading-relaxed text-neutral-600">
            {partnerPrefs.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      ) : null}

      {/* Grouped detail cards */}
      {sections.map((s) => (
        <div key={s.title} className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm">
          <h2 className="text-[15px] font-semibold">{s.title}</h2>
          <dl className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-3.5">
            {s.rows.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-xs text-neutral-400">{k}</dt>
                <dd className="mt-0.5 text-sm font-medium break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}

      {/* Photos */}
      {photos.length > 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm">
          <h2 className="text-[15px] font-semibold mb-3">Photos</h2>
          <div className={photos.length === 1 ? "" : "grid grid-cols-3 gap-3"}>
            {photos.map((p) => (
              <div key={p.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.webp ?? p.jpg ?? ""} alt="" className={`${photos.length === 1 ? "w-full aspect-[4/5]" : "aspect-square w-full"} object-cover rounded-xl border border-neutral-200`} />
                {p.isPrimary && photos.length > 1 && (
                  <span className="absolute top-2 left-2 text-[10px] font-semibold bg-white/95 text-[#440d10] rounded-full px-2 py-0.5 shadow-sm">Primary</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function ProfileForm({
  profile, accountEmail, photos, maxPhotos, editing, locked = false, houseRequired, returnTo,
  onSave, startInWizard = false, adminMode = false, photosManaged = false, extraFields,
}: {
  profile: P; accountEmail: string; maxDob: string; photos: PhotoItem[]; maxPhotos: number; editing: boolean; locked?: boolean; houseRequired: boolean; returnTo?: string;
  /** Defaults to the member save action; the admin panel passes its own. */
  onSave?: SaveFn;
  /** Open the wizard immediately instead of the read-only profile view. */
  startInWizard?: boolean;
  /** Admin edit: offer admin-only relationship options such as My Client. */
  adminMode?: boolean;
  /** Photos are moderated/uploaded elsewhere (admin panel) - only privacy is edited here. */
  photosManaged?: boolean;
  /** Extra hidden inputs, e.g. the member id an admin is editing. */
  extraFields?: Record<string, string>;
}) {
  const router = useRouter();
  const [state, setState] = useState<SaveState>({});
  const [pending, startTransition] = useTransition();
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [quickPending, setQuickPending] = useState<"" | "self" | "whatsapp">("");
  const [quickError, setQuickError] = useState("");
  const [quickWaUrl, setQuickWaUrl] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const minStep = editing ? 1 : 0; // returning users skip the welcome screen
  const [mode, setMode] = useState<"view" | "wizard">(startInWizard || !editing ? "wizard" : "view");
  const [step, setStep] = useState(() => {
    if (editing || startInWizard) return firstStepToResume(seedValues(profile, accountEmail));
    return hasDraftData(profile) ? firstStepToResume(seedValues(profile, accountEmail)) : 0;
  });
  const [trans, setTrans] = useState<{ from: number; dir: 1 | -1 } | null>(null);
  const [boxH, setBoxH] = useState<number | null>(null);
  const [stepErr, setStepErr] = useState("");
  const cardRefs = useRef(new Map<number, HTMLDivElement>());

  // Latest value of every named field - kept in sync from FormData so gating
  // works without making every input controlled.
  const [values, setValues] = useState<Vals>(() => seedValues(profile, accountEmail));
  const setField = (k: string, val: string) => setValues((v) => ({ ...v, [k]: val }));

  // DOB as three selects (day / month / year) like the original form; a hidden
  // input carries the real YYYY-MM-DD so the snapshot sees it in the same render.
  const [dobD, setDobD] = useState(() => v0(profile.date_of_birth, 2));
  const [dobM, setDobM] = useState(() => v0(profile.date_of_birth, 1));
  const [dobY, setDobY] = useState(() => v0(profile.date_of_birth, 0));

  // ---- Step-wise draft auto-save ---------------------------------------
  type DraftStatus = "idle" | "saving" | "saved" | "error" | "offline";
  const [draftStatus, setDraftStatus] = useState<DraftStatus>("idle");
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftBusy = useRef(false);
  const draftAgain = useRef(false);
  const saveFn: SaveFn = onSave ?? saveProfile;

  function buildDraftFormData(): FormData | null {
    const form = formRef.current;
    if (!form) return null;
    const fd = new FormData(form);
    // Same comments formatting as the final save so the draft matches it.
    const combinedComments = combineProfileComments(
      String(fd.get("comments") ?? ""),
      String(fd.get("requirements_text") ?? ""),
    );
    fd.set("comments", combinedComments.slice(0, 1000));
    fd.delete("requirements_text");
    fd.set("draft", "1");
    return fd;
  }

  async function saveDraft(): Promise<void> {
    if (locked) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setDraftStatus("offline");
      return;
    }
    if (draftBusy.current) {
      draftAgain.current = true;
      return;
    }
    const fd = buildDraftFormData();
    if (!fd) return;
    draftBusy.current = true;
    setDraftStatus("saving");
    try {
      const res = await saveFn({}, fd);
      if (res?.error) setDraftStatus("error");
      else setDraftStatus("saved");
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

  // Save whatever is typed when the connection comes back, and clear the timer
  // when the wizard unmounts.
  useEffect(() => {
    const onOnline = () => {
      if (mode === "wizard" && step >= 1 && step <= LAST_FIELD_STEP) {
        setDraftStatus("idle");
        void saveDraft();
      }
    };
    const onOffline = () => {
      if (mode === "wizard" && step >= 1) setDraftStatus("offline");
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


  // Snapshot every named field (incl. SelectOther/DOB hidden inputs).
  function snapshot(form: HTMLFormElement): Vals {
    const next: Vals = {};
    for (const [k, val] of new FormData(form)) if (typeof val === "string") next[k] = val;
    // Controlled selects keep their keys even when the DOM input momentarily
    // isn't there - but never force a default for the country switch.
    next.country_scope = next.country_scope || values.country_scope || "";
    return next;
  }

  function missingRequired(n: number, vals = values): [string, string][] {
    return requiredFor(n, vals).filter(([k]) => !vals[k]?.trim());
  }

  // Required fields filled → enables Continue. Format issues are checked on tap.
  function requiredFilled(n: number, vals = values): boolean {
    // Photos are optional: the last step can always be skipped.
    if (n === LAST_FIELD_STEP) return true;
    return missingRequired(n, vals).length === 0;
  }

  // Flag every empty required field on step n with the red-input mechanism and
  // return their labels for the "Missing: …" message.
  function flagMissing(n: number, vals = values): string[] {
    const missing = missingRequired(n, vals);
    if (missing.length) {
      setFieldErr((m) => {
        const nextMap = { ...m };
        for (const [k] of missing) nextMap[k] = REQUIRED_FLAG;
        return nextMap;
      });
    }
    return missing.map(([, label]) => label);
  }

  // Full validation for a step - returns an error message or null.
  function stepValid(n: number, vals = values): string | null {
    return stepProblem(n, vals);
  }

  function goTo(next: number) {
    if (next === step || trans) return;
    const oldH = cardRefs.current.get(step)?.offsetHeight ?? null;
    setTrans({ from: step, dir: next > step ? 1 : -1 });
    setStep(next);
    setStepErr("");
    if (oldH != null) setBoxH(oldH);
    window.scrollTo(0, 0);
  }

  function next() {
    const err = stepValid(step);
    if (err) { setStepErr(err); return; }
    goTo(step + 1);
  }

  // Animate the card container's height from the old step to the new one, then
  // release it back to auto - no layout jumps between steps of different heights.
  useLayoutEffect(() => {
    if (!trans) return;
    const newH = cardRefs.current.get(step)?.offsetHeight;
    const raf = requestAnimationFrame(() => setBoxH(newH ?? null));
    const t = setTimeout(() => { setTrans(null); setBoxH(null); }, DURATION + 30);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
  }, [trans, step]);

  // Final guard: if anything required was cleared after its step was passed,
  // jump back to the first incomplete step instead of submitting.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); // submission is always manual, via startTransition
    const fresh = snapshot(e.currentTarget);
    setValues(fresh);
    for (const s of [1, 2, 3, 4, LAST_FIELD_STEP]) {
      const err = stepValid(s, fresh);
      if (err) {
        setStepErr(err);
        goTo(s);
        return;
      }
    }
    const fd = new FormData(e.currentTarget);
    // Store About You + Partner Requirements in the single `comments` column
    // (keeps existing DB rows compatible); the PDF split reads it back.
    const combinedComments = combineProfileComments(
      String(fd.get("comments") ?? ""),
      String(fd.get("requirements_text") ?? ""),
    );
    fd.set("comments", combinedComments.slice(0, 1000));
    fd.delete("requirements_text");
    startTransition(async () => {
      let res: SaveState | undefined;
      try {
        res = await saveFn({}, fd);
      } catch {
        setState({ error: "Connection lost. Earlier steps are saved as a draft - check your internet and try again." });
        setDraftStatus(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error");
        return;
      }
      setState(res ?? {});
      setStepErr("");
      if (!res?.ok) return;
      setDraftStatus("saved");
      // First successful submission is the conversion; later edits are not a new lead.
      if (!editing) trackMetaEvent("Lead");
      
      // If profile just became complete and we have a returnTo, redirect there
      // Validate returnTo client-side as an extra safety check
      if (res.complete && res.returnTo) {
        const safePath = safeRedirectPath(res.returnTo, "/lounge");
        router.push(safePath);
        return;
      }
      
      if (editing) {
        // Edit mode: back to the profile view - the "You're all set" card is
        // only for first-time onboarding.
        setStep(minStep);
        setMode("view");
        window.scrollTo(0, 0);
      } else if (step !== STEP_COUNT && !trans) {
        goTo(STEP_COUNT);
      }
    });
  }

  async function handleQuickStart(mode: "self" | "whatsapp") {
    if (quickPending) return;
    setQuickError("");
    const fullName = v("full_name").trim().slice(0, 80);
    const mobile = v("mobile").trim().replace(/[\s-]/g, "");
    if (!fullName) { setQuickError("Please enter your name."); return; }
    if (!/^(03\d{9}|\+92\d{10}|\+\d{10,14})$/.test(mobile)) {
      setQuickError("Enter a valid WhatsApp number (03XXXXXXXXX or +92...).");
      return;
    }
    setQuickPending(mode);
    const fd = new FormData();
    fd.set("full_name", fullName);
    fd.set("mobile", mobile);
    fd.set("mode", mode);
    const res = await saveQuickStart(fd).catch(() => ({ error: "Could not save. Please try again." }));
    setQuickPending("");
    if (res?.error) { setQuickError(res.error); return; }
    // Keep the mounted wizard inputs in sync with the quick-start values.
    const form = formRef.current;
    if (form) {
      for (const el of Array.from(form.elements)) {
        if (el instanceof HTMLInputElement && el.name === "full_name") el.value = fullName;
        if (el instanceof HTMLInputElement && el.name === "mobile") el.value = mobile;
      }
    }
    setField("full_name", fullName);
    setField("mobile", mobile);
    if (mode === "self") { goTo(1); return; }
    const text = `Assalam o alaikum Zoujj team, main ${fullName} hoon. Meri email ${accountEmail} hai aur mujhe apni profile banwane me madad chahiye.`;
    setQuickWaUrl(`https://wa.me/${OFFICIAL_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`);
  }

  const v = (k: string) => values[k] ?? "";
  // A real calendar date only - e.g. 31 Feb resolves to empty + red day select.
  const dobDt = dobD && dobM && dobY ? new Date(+dobY, +dobM - 1, +dobD) : null;
  const dobReal = !!dobDt && dobDt.getFullYear() === +dobY && dobDt.getMonth() === +dobM - 1 && dobDt.getDate() === +dobD;
  const dobIso = dobReal ? `${dobY}-${dobM}-${dobD}` : "";
  const dobBad = !!(dobD && dobM && dobY) && !dobReal;
  const canGo = requiredFilled(step);
  const currentRelationship = v("relationship");
  const relationshipOptions: readonly string[] =
    adminMode || !currentRelationship || currentRelationship === "Self" || (RELATIONSHIPS as readonly string[]).includes(currentRelationship)
      ? (adminMode ? ADMIN_RELATIONSHIPS : RELATIONSHIPS)
      : [...RELATIONSHIPS, currentRelationship];
  const firstName = values.full_name?.trim().split(/\s+/)[0];

  if (locked || mode === "view" || (editing && step >= STEP_COUNT)) {
    return (
      <ProfileView
        values={values}
        photos={photos}
        locked={locked}
        partnerPrefs={formatPartnerPreferences(profile.partner_preferences)}
        onEdit={() => {
          if (locked) return;
          // Always reopen the wizard at step 1 - `step` may still hold a stale
          // value (e.g. the done step) from a previous session in this mount.
          setStep(minStep);
          setStepErr("");
          setDraftStatus("idle");
          setMode("wizard");
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  function stepClass(i: number) {
    const active = i === step;
    const exiting = trans?.from === i;
    if (!active && !exiting) return "hidden";
    if (exiting) return `absolute inset-x-0 top-0 ${trans!.dir === 1 ? "wiz-out-left" : "wiz-out-right"}`;
    if (trans) return trans.dir === 1 ? "wiz-in-right" : "wiz-in-left";
    return "";
  }

  // Location text input - full-width row on step 2, after the Pakistan /
  // Overseas conditional blocks.
  const areaField = (
      <label className="block"><span className={lbl}>Location *</span>
      <input name="area" maxLength={60} defaultValue={v("area")} placeholder="e.g., Bahria Town, G-11, DHA Phase 6"
        className={`${input} text-[12px] px-2 ${fieldErr.area ? errInput : ""}`}
        onBlur={capitalize} />
      {fieldErr.area && fieldErr.area !== REQUIRED_FLAG ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.area}</p> : null}
    </label>
  );

  const steps = [
    // 0 - Welcome / quick start (name + WhatsApp number, then choose self-fill or WhatsApp help)
    <div key="welcome" className="bg-white border rounded-2xl px-6 py-10 sm:px-10 text-center shadow-sm">
      <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="mx-auto h-12 w-auto" priority />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Welcome to Zoujj</h1>
      <p lang="ur" className="mt-2 text-lg text-neutral-500">خوش آمدید</p>
      <p className="mt-3 text-[14px] text-neutral-500 max-w-sm mx-auto">
        Start with just your name and WhatsApp number. Then either create your profile yourself or get help from Zoujj on WhatsApp.
      </p>

      {quickWaUrl ? (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-left">
          <p className="text-[15px] font-semibold text-neutral-900">Details saved</p>
          <p className="mt-1 text-[13px] leading-relaxed text-neutral-600">
            Our team can collect the rest of your details on WhatsApp and prepare your profile. Your profile stays hidden until review.
          </p>
          <a
            href={quickWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#25D366] px-5 text-[14px] font-semibold text-white transition hover:bg-[#1fb457]"
          >
            Get Help from Zoujj on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => goTo(1)}
            className="mt-2 min-h-10 w-full rounded-xl border border-line bg-white px-5 text-[13px] font-medium text-neutral-700 transition hover:border-brand hover:text-brand"
          >
            Create My Profile
          </button>
        </div>
      ) : (
        <>
          <div className="mx-auto mt-6 max-w-sm space-y-3.5 text-left">
            <label className="block">
              <span className="text-[13px] font-medium text-neutral-600">Name *</span>
              <input
                name="full_name"
                maxLength={80}
                value={v("full_name")}
                onChange={(e) => setField("full_name", e.target.value)}
                placeholder="Your full name"
                autoComplete="name"
                className={`${input} text-[13px] px-3`}
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-medium text-neutral-600">WhatsApp number *</span>
              <input
                name="mobile"
                type="tel"
                inputMode="tel"
                maxLength={20}
                value={v("mobile")}
                onChange={(e) => setField("mobile", e.target.value)}
                placeholder="03001234567 or +92..."
                autoComplete="tel"
                className={`${input} text-[13px] px-3`}
              />
            </label>
            <p className="text-[11px] leading-relaxed text-neutral-500">
              By continuing you agree to our{" "}
              <Link href="/legal" className="font-medium text-brand hover:underline">Privacy Policy</Link>{" "}
              and to be contacted on WhatsApp by the Zoujj team about your profile.
            </p>
          </div>

          {quickError && (
            <p role="alert" className="mx-auto mt-3 max-w-sm rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-700">
              {quickError}
            </p>
          )}

          <div className="mx-auto mt-5 flex max-w-sm flex-col gap-2.5">
            <button
              type="button"
              disabled={!!quickPending}
              onClick={() => handleQuickStart("self")}
              className="min-h-11 w-full rounded-xl bg-brand px-6 text-[15px] font-medium text-white transition hover:bg-brand/90 active:scale-[0.98] disabled:opacity-60"
            >
              {quickPending === "self" ? "Saving..." : "Create My Profile"}
            </button>
            <button
              type="button"
              disabled={!!quickPending}
              onClick={() => handleQuickStart("whatsapp")}
              className="min-h-11 w-full rounded-xl border border-emerald-300 bg-emerald-50 px-6 text-[14px] font-semibold text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-100 active:scale-[0.98] disabled:opacity-60"
            >
              {quickPending === "whatsapp" ? "Saving..." : "Get Help from Zoujj on WhatsApp"}
            </button>
          </div>
          <p className="mt-3 text-xs text-neutral-400">Self-fill takes about 2 minutes.</p>
        </>
      )}
    </div>,

    // 1 - Personal (popup order: relationship|name → marital → children pair → gender|dob → height|colour)
    <div key="personal" className="bg-white border rounded-2xl p-6 sm:p-8 shadow-sm">
      {/* Intro header from the original form - shown on the first field step only */}
      <div className="mb-6 text-center">
        <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="mx-auto h-9 w-auto" priority />
        <p className="mt-4 text-[15px] leading-relaxed text-neutral-600">
          Please fill in your details to let suitable matches view and connect with you.
        </p>
        <p lang="ur" className="mt-2 text-sm text-neutral-500">پاکستان کا پہلا محفوظ اور فیملی فرینڈلی میچ میکنگ پلیٹ فارم - اپنا پروفائل مکمل کریں</p>
      </div>
      <StepHeader title="Personal details" sub="The basics about the member this profile is for." />
      <div className="space-y-4">
        <div className={grid2}>
          <div>
            <span className={lbl}>Relationship *</span>
            <select name="relationship" defaultValue={currentRelationship === "Self" ? "Myself" : currentRelationship}
              onChange={(e) => {
                const rel = e.target.value;
                let newGender = v("gender");
                if (rel === "My Son" || rel === "My Brother") newGender = "male";
                else if (rel === "My Daughter" || rel === "My Sister") newGender = "female";
                setValues((cur) => ({ ...cur, relationship: rel, gender: newGender }));
              }}
              className={`${input} text-[12px] px-2 ${fieldErr.relationship ? errInput : ""}`}>
              <option value="">Select…</option>
              {relationshipOptions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <label className="block"><span className={lbl}>Name *</span>
            <input name="full_name" maxLength={80} defaultValue={v("full_name")} autoComplete="name"
              className={`${input} text-[12px] px-2 ${fieldErr.full_name ? errInput : ""}`}
              onBlur={capitalize} />
            {fieldErr.full_name ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.full_name}</p> : <p className={hint}>Shown to other members as initials only (e.g. M.A.K) for privacy.</p>}
          </label>
        </div>
        <div>
          <SelectOther name="marital_status" label="Marital Status" required options={MARITAL} defaultValue={displayMarital(v("marital_status"))} />
        </div>
        {showsChildren(v("marital_status")) && (
          <div className={grid2}>
            <div className={hasKids(v("children_details")) ? "" : "min-[360px]:col-span-2"}>
              <span className={lbl}>Children Details *</span>
              <select name="children_details" defaultValue={v("children_details")}
                className={`${input} text-[12px] px-2 ${fieldErr.children_details ? errInput : ""}`}>
                <option value="">Select…</option>
                {CHILDREN_DETAILS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            {hasKids(v("children_details")) && (
              <div>
                <span className={lbl}>Number of Children (بچوں کی تعداد) *</span>
                <select name="children_count" defaultValue={v("children_count")}
                  className={`${input} text-[12px] px-2 ${fieldErr.children_count ? errInput : ""}`}>
                  <option value="">Select…</option>
                  {CHILDREN_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        <div>
          <SelectOther name="marriage_timeline" label="Marriage Timeline / شادی کا ارادہ" required options={MARRIAGE_TIMELINES} defaultValue={v("marriage_timeline")}
            otherLabel="When do you plan to marry? *" otherPlaceholder="e.g., within 3 years" />
        </div>
        <div className={grid2}>
          <div>
            <span className={lbl}>Gender *</span>
            {(() => {
              const rel = v("relationship");
              const isLocked = rel === "My Son" || rel === "My Brother" || rel === "My Daughter" || rel === "My Sister";
              const lockedGender = (rel === "My Son" || rel === "My Brother") ? "male" : (rel === "My Daughter" || rel === "My Sister") ? "female" : "";
              const lockedLabel = lockedGender === "male" ? "Groom (Male)" : lockedGender === "female" ? "Bride (Female)" : "Select…";
              
              return isLocked ? (
                <>
                  <div className={`${input} text-[12px] px-2 bg-neutral-100 cursor-not-allowed flex items-center`}>
                    {lockedLabel}
                  </div>
                  <input type="hidden" name="gender" value={lockedGender} />
                </>
              ) : (
                <select name="gender" value={v("gender")} onChange={(e) => setField("gender", e.target.value)}
                  className={`${input} text-[12px] px-2 ${fieldErr.gender ? errInput : ""}`}>
                  <option value="">Select…</option>
                  <option value="female">Bride (Female)</option>
                  <option value="male">Groom (Male)</option>
                </select>
              );
            })()}
            {fieldErr.gender ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.gender}</p> : null}
          </div>
          <div>
            <span className={lbl}>Date of Birth *</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              <select aria-label="Day" value={dobD} onChange={(e) => setDobD(e.target.value)}
                className={`${dobSel} ${dobBad || fieldErr.date_of_birth ? errInput : ""}`}>
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
                  <option key={d} value={d}>{+d}</option>
                ))}
              </select>
              <select aria-label="Month" value={dobM} onChange={(e) => setDobM(e.target.value)} className={dobSel}>
                <option value="">Month</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>
                ))}
              </select>
              <select aria-label="Year" value={dobY} onChange={(e) => setDobY(e.target.value)} className={dobSel}>
                <option value="">Year</option>
                {Array.from({ length: new Date().getFullYear() - 18 - 1940 + 1 }, (_, i) => String(new Date().getFullYear() - 18 - i)).map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <input type="hidden" name="date_of_birth" value={dobIso} />
            {fieldErr.date_of_birth && fieldErr.date_of_birth !== REQUIRED_FLAG ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.date_of_birth}</p> : null}
          </div>
        </div>
        <div className={grid2}>
          <div>
            <span className={lbl}>Height</span>
            <select name="height_cm" defaultValue={v("height_cm")} className={input}>
              <option value="">Select…</option>
              {HEIGHTS.map((h) => <option key={h.cm} value={h.cm}>{h.label}</option>)}
            </select>
          </div>
          <div>
            <span className={lbl}>Complexion</span>
            <select name="complexion" defaultValue={v("complexion")} className={input}>
              <option value="">Select…</option>
              {COMPLEXIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </div>
    </div>,

    // 2 - Background & location (pairs: religion|sect → education|profession → income|country → province / cities / overseas → location)
    <div key="background" className="bg-white border rounded-2xl p-6 sm:p-8 shadow-sm">
      <StepHeader title="Background & location" sub="Faith, work and where the member lives." />
      <div className="space-y-4">
        <div className={grid2}>
          <div>
            <span className={lbl}>Religion *</span>
            <select name="religion" value={v("religion")}
              onChange={(e) => {
                const rel = e.target.value;
                setValues((cur) => ({ ...cur, religion: rel, sect: rel === "Islam" ? cur.sect : "" }));
                if (rel !== "Islam") setFieldErr((m) => ({ ...m, sect: "" }));
              }}
              className={`${input} text-[12px] px-2 ${fieldErr.religion ? errInput : ""}`}>
              <option value="">Select…</option>
              {RELIGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          {v("religion") === "Islam" && (
            <SelectOther name="sect" label="Sect" required options={SECTS} defaultValue={v("sect")} />
          )}
        </div>
        <div>
          <SelectOther name="caste" label="Caste (ذات)" options={CASTES} defaultValue={v("caste")} searchable />
        </div>
        <div className={grid2}>
          <SelectOther name="education" label="Education" required options={EDUCATION} defaultValue={v("education")}
            otherLabel="Please specify your education *" otherPlaceholder="e.g., 5th class pass, religious school" />
          <SelectOther name="profession" label="Profession" required options={PROFESSIONS} defaultValue={v("profession")} />
        </div>
        <div className={grid2}>
          <SelectOther name="monthly_income" label="Monthly Income" options={INCOMES} defaultValue={v("monthly_income")} />
          <div>
            <span className={lbl}>Country *</span>
            <select name="country_scope" value={v("country_scope")}
              onChange={(e) => {
                const val = e.target.value;
                // Switching the country scope clears the other branch's values.
                setValues((cur) => ({
                  ...cur,
                  country_scope: val,
                  ...(val === "Pakistan" ? { country: "" } : { province: "", home_city: "", city: "", country: val.startsWith("Overseas") ? cur.country : "" }),
                }));
                setFieldErr((m) => ({ ...m, country_scope: "", country: "", province: "", home_city: "", city: "" }));
              }}
              className={`${input} text-[12px] px-2 ${fieldErr.country_scope ? errInput : ""}`}>
              <option value="">Select…</option>
              {COUNTRY_SCOPES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {isPakistan(values) && (
          <>
            <div>
              <span className={lbl}>Province *</span>
              <select name="province" value={v("province")}
                onChange={(e) => setValues((cur) => ({ ...cur, province: e.target.value, home_city: "" }))}
                className={`${input} text-[12px] px-2 ${fieldErr.province ? errInput : ""}`}>
                <option value="">Select…</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className={grid2}>
              <div>
                <span className={lbl}>Home City *</span>
                <select name="home_city" value={v("home_city")} onChange={(e) => setField("home_city", e.target.value)}
                  className={`${input} text-[12px] px-2 ${fieldErr.home_city ? errInput : ""}`}>
                  <option value="">Select…</option>
                  {(PROVINCE_CITIES[v("province")] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <span className={lbl}>Current City *</span>
                <select name="city" value={v("city")} onChange={(e) => setField("city", e.target.value)}
                  className={`${input} text-[12px] px-2 ${fieldErr.city ? errInput : ""}`}>
                  <option value="">Select…</option>
                  {ALL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <p className={hint}>Where you currently live/work</p>
              </div>
            </div>
          </>
        )}
        {v("country_scope").startsWith("Overseas") && (
          <>
            <div>
              <span className={lbl}>Overseas Countries *</span>
              <select name="country" value={v("country")} onChange={(e) => setField("country", e.target.value)}
                className={`${input} text-[12px] px-2 ${fieldErr.country ? errInput : ""}`}>
                <option value="">Select…</option>
                {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block">
                <span className={lbl}>Current City (abroad) *</span>
                <input name="current_city_abroad" maxLength={60} defaultValue={v("current_city_abroad")}
                  placeholder="e.g., London, Dubai, Toronto"
                  className={`${input} text-[12px] px-2 ${fieldErr.current_city_abroad ? errInput : ""}`}
                  onBlur={capitalize} />
              </label>
            </div>
          </>
        )}
        {areaField}
        <div className="flex items-start gap-3 rounded-xl border border-brand/10 bg-brand/5 p-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-4 w-4 shrink-0 text-brand">
            <rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
          <p className="text-[13px] leading-relaxed text-neutral-600">
            General area only: never your exact address. Members see your city and area, nothing more precise.
          </p>
        </div>
      </div>
    </div>,

    // 3 - Family & home (house → house size → parents → siblings)
    <div key="family" className="bg-white border rounded-2xl p-6 sm:p-8 shadow-sm">
      <StepHeader title="Family &amp; Home" sub="Family background - some fields are required." />
      <div className="space-y-4">
        <div className={grid2}>
          <SelectOther name="house" label="House / گھر" required options={HOUSES} defaultValue={v("house")}
            otherLabel="Please specify house / رہائش" otherPlaceholder="e.g. Government Provided / Company Provided" otherRequired />
          <SelectOther name="house_size" label="House Size" required options={HOUSE_SIZES} defaultValue={v("house_size")}
            otherLabel="Enter house size *" otherPlaceholder="e.g. 2, 2.5 or 4 marla" otherRequired />
        </div>
        <div className={grid2}>
          <label className="block">
            <span className={lbl}>Years at this address *</span>
            <input name="house_years" type="number" min={0} max={100} inputMode="numeric" defaultValue={v("house_years")}
              placeholder="e.g., 5"
              className={`${input} text-[12px] px-2 ${fieldErr.house_years ? errInput : ""}`} />
            {fieldErr.house_years ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.house_years}</p> : <p className={hint}>How long you have lived at your current house/address</p>}
          </label>
          <label className="block">
            <span className={lbl}>Years in this city *</span>
            <input name="city_years" type="number" min={0} max={100} inputMode="numeric" defaultValue={v("city_years")}
              placeholder="e.g., 8"
              className={`${input} text-[12px] px-2 ${fieldErr.city_years ? errInput : ""}`} />
            {fieldErr.city_years ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.city_years}</p> : <p className={hint}>How long you have lived in your current city</p>}
          </label>
        </div>
        <div className={grid2}>
          <label className="block"><span className={lbl}>Father Occupation</span>
            <input name="father_occupation" maxLength={60} defaultValue={v("father_occupation")} className={input} onBlur={capitalize} />
          </label>
          <label className="block"><span className={lbl}>Mother Occupation</span>
            <input name="mother_occupation" maxLength={60} defaultValue={v("mother_occupation")} className={input} onBlur={capitalize} />
          </label>
        </div>
        <div className={grid2}>
          <div>
            <span className={lbl}>Father Birth City *</span>
            <select name="father_birth_city" value={v("father_birth_city")} onChange={(e) => setField("father_birth_city", e.target.value)}
              className={`${input} text-[12px] px-2 ${fieldErr.father_birth_city ? errInput : ""}`}>
              <option value="">Select…</option>
              {PARENT_BIRTH_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <span className={lbl}>Mother Birth City *</span>
            <select name="mother_birth_city" value={v("mother_birth_city")} onChange={(e) => setField("mother_birth_city", e.target.value)}
              className={`${input} text-[12px] px-2 ${fieldErr.mother_birth_city ? errInput : ""}`}>
              <option value="">Select…</option>
              {PARENT_BIRTH_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className={grid2}>
          <div>
            <span className={lbl}>Brothers</span>
            <select name="brothers" value={v("brothers")} onChange={(e) => setValues((cur) => ({ ...cur, brothers: e.target.value, brothers_married: +e.target.value > 0 ? cur.brothers_married : "" }))} className={input}>
              <option value="">Select…</option>
              {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <span className={lbl}>Sisters</span>
            <select name="sisters" value={v("sisters")} onChange={(e) => setValues((cur) => ({ ...cur, sisters: e.target.value, sisters_married: +e.target.value > 0 ? cur.sisters_married : "" }))} className={input}>
              <option value="">Select…</option>
              {SIBLING_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
        {(+v("brothers") > 0 || +v("sisters") > 0) && (
          <div>
            <span className="block text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-1.5">Married</span>
            <div className={grid2}>
              <div className={+v("brothers") > 0 ? "" : "hidden min-[360px]:block"}>
                {+v("brothers") > 0 && (
                  <>
                    <span className={lbl}>Brothers *</span>
                    <select name="brothers_married" value={v("brothers_married")} onChange={(e) => setField("brothers_married", e.target.value)}
                      className={`${input} text-[12px] px-2 ${fieldErr.brothers_married ? errInput : ""}`}>
                      <option value="">Select…</option>
                      {SIBLING_COUNTS.filter((n) => +n <= +v("brothers")).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </>
                )}
              </div>
              <div className={+v("sisters") > 0 ? "" : "hidden min-[360px]:block"}>
                {+v("sisters") > 0 && (
                  <>
                    <span className={lbl}>Sisters *</span>
                    <select name="sisters_married" value={v("sisters_married")} onChange={(e) => setField("sisters_married", e.target.value)}
                      className={`${input} text-[12px] px-2 ${fieldErr.sisters_married ? errInput : ""}`}>
                      <option value="">Select…</option>
                      {SIBLING_COUNTS.filter((n) => +n <= +v("sisters")).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,

    // 4 - Contact & details (WhatsApp → email → disability → define → comments)
    <div key="contact" className="bg-white border rounded-2xl p-6 sm:p-8 shadow-sm">
      <StepHeader title="Contact & details" sub="How matches reach you, and anything else we should know." />
      <div className="space-y-4">
        <div className={grid2}>
          <label className="block"><span className={lbl}>WhatsApp / Number *</span>
            <input name="mobile" inputMode="tel" maxLength={20} defaultValue={v("mobile")} placeholder="03001234567 or +92..."
              className={`${input} text-[12px] px-2 ${fieldErr.mobile ? errInput : ""}`}
              autoComplete="tel"
              onBlur={(e) => {
                const mobile = e.target.value.replace(/[\s-]/g, "");
                const ok = !mobile || MOBILE_RE.test(mobile);
                setFieldErr((m) => ({ ...m, mobile: ok ? "" : "Enter a valid Pakistani number (03XXXXXXXXX or +92...) or international number (+<digits>)." }));
              }} />
            {fieldErr.mobile ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.mobile}</p> : <p className={hint}>Hidden from members until you accept their request.</p>}
          </label>
          <label className="block"><span className={lbl}>Email *</span>
            <input name="email" type="email" inputMode="email" maxLength={254} defaultValue={v("email")} placeholder="you@example.com"
              className={`${input} text-[12px] px-2 ${fieldErr.email ? errInput : ""}`}
              autoComplete="email"
              onBlur={(e) => {
                const ok = !e.target.value.trim() || EMAIL_RE.test(e.target.value.trim());
                setFieldErr((m) => ({ ...m, email: ok ? "" : "Enter a valid email address." }));
              }} />
            {fieldErr.email ? <p className="mt-1.5 text-xs text-red-500">{fieldErr.email}</p> : <p className={hint}>Hidden from members until you accept their request.</p>}
          </label>
        </div>
        <div className={grid2}>
          <div className={v("disability") === "Yes" ? "" : "min-[360px]:col-span-2"}>
            <span className={lbl}>Disability / Health Issues (if any)</span>
            <select name="disability" defaultValue={v("disability")}
              onChange={() => {
                setValues((cur) => ({ ...cur, disability_details: "" }));
                setFieldErr((m) => ({ ...m, disability_details: "" }));
              }}
              className={`${input} text-[12px] px-2 ${fieldErr.disability ? errInput : ""}`}>
              <option value="">Select…</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>
          {v("disability") === "Yes" && (
            <label className="block"><span className={lbl}>Define Disability / Health Issue *</span>
              <input name="disability_details" maxLength={200} defaultValue={v("disability_details")}
                className={`${input} text-[12px] px-2 ${fieldErr.disability_details ? errInput : ""}`}
                onBlur={capitalize} />
            </label>
          )}
        </div>
      </div>
    </div>,

    // 5 - Photos (upload pipeline + the original "Photo Privacy" field).
    // Photo-exempt professions skip upload entirely; leftover photos stay deletable.
    // Admin edits manage photos in the Photos section, so only privacy is shown.
    <div key="photos" className="bg-white border rounded-2xl p-6 sm:p-8 shadow-sm">
      {photosManaged ? (
        <>
          <StepHeader title="Photos & privacy" sub="Photos for this profile are managed in the Photos section on this page." />
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-[13px] leading-relaxed text-neutral-700">
            Moderate or upload photos above (same 3-photo limit). Only the privacy setting is saved from this form.
          </div>
          <div className="mt-4">
            <span className={lbl}>Photo Privacy</span>
            <select name="photo_privacy" defaultValue={v("photo_privacy") || "Blurred until I accept a request"} className={input}>
              {PHOTO_PRIVACY.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </>
      ) : isPhotoExemptProfession(v("profession")) ? (
        <>
          <StepHeader
            title="Photos not required"
            sub="For your profession we do not collect photos on Zoujj."
          />
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-[13px] leading-relaxed text-neutral-700 space-y-2">
            <p>
              For the safety of our institutions and their personnel, Zoujj does not ask for or
              collect photos from Armed Forces / Law Enforcement or Aviation professionals — in
              uniform or not. You can still match normally; once both sides connect and share
              WhatsApp, you may send pictures privately yourselves.
            </p>
            <p dir="rtl" className="font-urdu text-right">
              اداروں اور ان سے وابستہ افراد کی حفاظت کے لیے، زوّج مسلح افواج / قانون نافذ کرنے والے اداروں
              یا ایوی ایشن پیشہ ور افراد سے کوئی تصویر نہیں مانگتا — وردی میں ہو یا بغیر۔ آپ عام طریقے سے
              میچ کر سکتے ہیں؛ جب دونوں طرف رابطہ ہو جائے اور واٹس ایپ شیئر ہو، آپ خود نجی طور پر تصاویر بھیج سکتے ہیں۔
            </p>
          </div>
          {photos.length > 0 && (
            <div className="mt-4">
              <span className={lbl}>Your existing photos (hidden from other members)</span>
              <div className="mt-1.5"><PhotoManager photos={photos} max={maxPhotos} allowUpload={false} /></div>
            </div>
          )}
          <input type="hidden" name="photo_privacy" value={v("photo_privacy") || "Visible only after I accept a request"} />
        </>
      ) : (
        <>
          <StepHeader title="Your photos" sub="A clear, recent photo makes a real difference." />
          <span className={lbl}>Upload Photos (up to 3) / تصاویر اپ لوڈ کریں</span>
          <div className="mt-1.5"><PhotoManager photos={photos} max={maxPhotos} /></div>
          {!photos.length && <p className="mt-3 text-xs text-neutral-500">Optional. You can add photos later — they only appear after admin approval.</p>}
          <div className="mt-4">
            <span className={lbl}>Photo Privacy</span>
            <select name="photo_privacy" defaultValue={v("photo_privacy") || "Blurred until I accept a request"} className={input}>
              {PHOTO_PRIVACY.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </>
      )}
      <label className="mt-4 block"><span className={lbl}>About You</span>
        <textarea name="comments" rows={4} maxLength={650} defaultValue={v("comments")}
          className={`${input} min-h-[110px] resize-y`}
          placeholder={
            displayMarital(v("marital_status")) === "First Marriage"
              ? "اپنے بارے میں مختصر لکھیں (تعلیم، پیشہ، مزاج، خوبیاں)۔"
              : "اپنی صورتحال مختصر لکھیں (مثلاً دوسری شادی، بچوں کی تفصیل، تعلیم، پیشہ، مزاج)۔"
          } />
      </label>
      <div className="mt-5 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4">
        <h2 className="text-[15px] font-semibold text-ink">Partner Preferences</h2>
        <p className="mb-3 mt-1 text-xs text-muted">Optional. Leave any field on “Any / No preference” or blank.</p>
        <PartnerPreferencesFields defaults={profile.partner_preferences} />
      </div>
      <label className="mt-4 block"><span className={lbl}>Additional Notes</span>
        <textarea name="requirements_text" rows={3} maxLength={300} defaultValue={v("requirements_text")}
          className={`${input} min-h-[95px] resize-y`}
          placeholder="Any extra preference or note about the desired match." />
        <span className={hint}>Saved with Partner Preferences and shown in the Requirements card on the profile PDF.</span>
      </label>
    </div>,

    // 6 - Done
    <div key="done" className="bg-white border rounded-2xl px-6 py-12 sm:px-10 text-center shadow-sm">
      <div className="wiz-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand">
        <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none">
          <path d="M5 12.5l4.5 4.5L19 7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="wiz-check-path" />
        </svg>
      </div>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">
        You&apos;re all set{firstName ? `, ${firstName}` : ""}!
      </h1>
      <p className="mt-3 text-[15px] text-neutral-500 max-w-sm mx-auto">
        {state.complete === false
          ? "Your profile is saved. Add any remaining details to unlock the full lounge."
          : "Your profile is saved. Welcome to Zoujj. Take a look around the member lounge."}
      </p>
      <Link
        href="/lounge"
        className="mt-8 inline-flex w-full sm:w-auto sm:min-w-56 min-h-11 items-center justify-center rounded-xl bg-brand px-8 text-[15px] font-medium text-white transition active:scale-[0.98] hover:bg-brand/90"
      >
        Go to your account
      </Link>
    </div>,
  ];

  return (
    <form
      ref={formRef}
      noValidate
      // Defer to a microtask: SelectOther/segmented hidden inputs only receive
      // their new value once React re-renders after this same change event.
      onChange={(e) => {
        // The welcome step is controlled directly via setField; don't let the
        // snapshot of hidden wizard inputs overwrite name / WhatsApp number.
        if (step === 0) return;
        const form = e.currentTarget;
        queueMicrotask(() => {
          const fresh = snapshot(form);
          setValues(fresh);
          // Drop "Required" highlights as soon as their field has a value, and
          // clear the "Missing: …" line once the step is complete.
          setFieldErr((m) => {
            let nextMap: Record<string, string> | null = null;
            for (const k of Object.keys(m)) {
              if (m[k] === REQUIRED_FLAG && fresh[k]?.trim()) (nextMap ??= { ...m })[k] = "";
            }
            return nextMap ?? m;
          });
          setStepErr((err) => (err.startsWith("Missing:") && requiredFilled(step, fresh) ? "" : err));
          if (step >= 1 && step <= LAST_FIELD_STEP) scheduleDraftSave();
        });
      }}
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        // Enter inside a field should never submit the whole wizard early
        // (comments textarea keeps normal Enter behaviour).
        const tag = (e.target as HTMLElement).tagName;
        if (e.key === "Enter" && (tag === "INPUT" || tag === "SELECT")) e.preventDefault();
      }}
    >
      <input type="hidden" name="returnTo" value={returnTo || ""} />
      {extraFields && Object.entries(extraFields).map(([k, val]) => (
        <input key={k} type="hidden" name={k} value={val} />
      ))}
      {step >= 1 && (
        <div className="mb-5">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-neutral-500">{Math.min(step, DISPLAY_STEPS)} of {DISPLAY_STEPS}</span>
            {editing && step < STEP_COUNT && <span className="text-neutral-400">{adminMode ? "Admin edit" : "Editing your profile"}</span>}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-neutral-200/70">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-500"
              style={{ width: `${(Math.min(step, DISPLAY_STEPS) / DISPLAY_STEPS) * 100}%`, transitionTimingFunction: SPRING }}
            />
          </div>
          {draftStatus !== "idle" && (
            <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px]">
              <span
                aria-live="polite"
                className={draftStatus === "error" ? "font-medium text-red-500" : draftStatus === "offline" ? "font-medium text-amber-600" : "text-neutral-400"}
              >
                {draftStatus === "saving" && "Saving draft..."}
                {draftStatus === "saved" && "Draft saved"}
                {draftStatus === "offline" && "You are offline. Your draft will save when internet returns."}
                {draftStatus === "error" && "Draft not saved. Check your internet and try again."}
              </span>
              {draftStatus === "error" && (
                <button type="button" onClick={() => void saveDraft()} className="shrink-0 font-medium text-brand underline">
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div
        style={{ height: boxH ?? undefined, transitionTimingFunction: SPRING }}
        className={`relative transition-[height] duration-[350ms] ${trans ? "overflow-hidden" : ""}`}
      >
        {steps.map((el, i) => (
          <div
            key={i}
            ref={(el2) => { if (el2) cardRefs.current.set(i, el2); else cardRefs.current.delete(i); }}
            className={stepClass(i)}
            aria-hidden={i !== step}
          >
            {el}
          </div>
        ))}
      </div>

      {step >= 1 && step <= LAST_FIELD_STEP && (
        <div className="sticky bottom-0 z-20 mt-6 border-t border-neutral-200/70 bg-neutral-50/85 py-3 backdrop-blur-lg">
          <div className="flex items-center gap-3">
            {step > minStep ? (
              <button
                type="button"
                onClick={() => goTo(step - 1)}
                disabled={pending || !!trans}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl px-4 text-[15px] font-medium text-neutral-600 transition active:scale-[0.98] hover:bg-neutral-100 disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M15 18l-6-6 6-6" /></svg>
                Back
              </button>
            ) : (
              <span className="w-0" />
            )}
            {step < LAST_FIELD_STEP ? (
              <button
                type="button"
                onClick={() => {
                  const missing = flagMissing(step);
                  if (missing.length) { setStepErr(`Missing: ${missing.join(", ")}`); return; }
                  const err = stepValid(step);
                  if (err) { setStepErr(err); return; }
                  if (draftTimer.current) { clearTimeout(draftTimer.current); draftTimer.current = null; }
                  void saveDraft();
                  next();
                }}
                disabled={!!trans || pending}
                className="min-h-11 flex-1 rounded-xl bg-brand text-[15px] font-medium text-white transition active:scale-[0.98] hover:bg-brand/90 disabled:opacity-40"
              >
                Continue
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canGo || pending || !!trans}
                className="min-h-11 flex-1 rounded-xl bg-brand text-[15px] font-medium text-white transition active:scale-[0.98] hover:bg-brand/90 disabled:opacity-40"
              >
                {pending ? "Saving…" : editing ? "Save profile" : "Finish"}
              </button>
            )}
          </div>
          {(stepErr || state.error) && (
            <p className="mt-2 text-sm font-medium text-red-600">{stepErr || state.error}</p>
          )}
        </div>
      )}
    </form>
  );
}
