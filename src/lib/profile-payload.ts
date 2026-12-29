import { ADMIN_RELATIONSHIPS, RELATIONSHIPS } from "./options";
import { buildPartnerPreferencesFromForm } from "./partner-preferences";
import { combineProfileComments } from "./profile-text";

// Shared by the member profile save and the admin full-profile edit.
// Full saves behave like before (required-field checks + friendly errors);
// draft saves (step-wise auto-save from the profile wizard) skip required
// checks, keep every previously saved value and never write a value that
// would break a database constraint.

export const PROFILE_AREA_RE = /^[a-zA-Z0-9\s\-\/,.()&'\u0600-\u06FF]+$/;
export const PROFILE_MOBILE_RE = /^(03\d{9}|\+92\d{10}|\+\d{10,14})$/;
export const PROFILE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_PHOTO_PRIVACY = "Blurred until I accept a request";

export type ProfileSaveMode = "member" | "admin";

export type BuildProfileOptions = {
  mode: ProfileSaveMode;
  /** Draft / auto-save: skip required-field checks and keep invalid inputs out of the payload. */
  draft: boolean;
  /** Current relationship on the row, so a member can keep an admin-assigned value. */
  existingRelationship?: string | null;
};

export type ProfilePayloadResult =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; error: string };

export function normalizeRelationship(value: unknown): string {
  const v = String(value ?? "").trim();
  return v === "Self" ? "Myself" : v;
}

export function isRelationshipAllowed(value: string, mode: ProfileSaveMode, existing?: string | null): boolean {
  if (!value) return false;
  const list = (mode === "admin" ? ADMIN_RELATIONSHIPS : RELATIONSHIPS) as readonly string[];
  if (list.includes(value)) return true;
  // A value set earlier by an admin (e.g. "My Client") may stay as-is on a member profile.
  return mode === "member" && normalizeRelationship(existing) === value;
}

export function buildProfilePayload(form: FormData, opts: BuildProfileOptions): ProfilePayloadResult {
  const { mode, draft } = opts;

  const text = (k: string, max = 120) => {
    const v = String(form.get(k) ?? "").trim();
    return v ? v.slice(0, max) : null;
  };
  const count = (k: string) => {
    const raw = String(form.get(k) ?? "").trim();
    if (!raw) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 20 ? Math.round(v) : null;
  };
  const years = (k: string) => {
    const raw = String(form.get(k) ?? "").trim();
    if (!raw) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : null;
  };
  const cityText = (v: string | null) => (v && v.length >= 2 ? v.slice(0, 60) : null);

  const fullName = text("full_name", 80);
  const relationship = normalizeRelationship(form.get("relationship"));
  const genderRaw = text("gender");
  const gender = genderRaw === "male" || genderRaw === "female" ? genderRaw : null;
  const religion = text("religion");
  const sect = text("sect");
  const caste = text("caste");
  const mobileRaw = text("mobile", 20)?.replace(/[\s-]/g, "") ?? null;
  const emailRaw = text("email", 254);
  const email = emailRaw ? emailRaw.toLowerCase() : null;
  const area = text("area", 60);
  const dob = text("date_of_birth", 10);

  const brothers = count("brothers");
  const sisters = count("sisters");
  let brothersMarried = count("brothers_married");
  let sistersMarried = count("sisters_married");

  // "Country" is a Pakistan / Overseas switch; the overseas pick is `country`.
  const scope = text("country_scope");
  const country = scope === "Pakistan" ? "Pakistan" : text("country");
  const province = country === "Pakistan" ? text("province") : null;
  const city = cityText(country === "Pakistan" ? text("city") : null);
  const currentCityAbroad = cityText(country !== "Pakistan" ? text("current_city_abroad") : null);
  const homeCity = cityText(country === "Pakistan" ? text("home_city") : null);

  const house = text("house");
  const houseSize = text("house_size");

  const heightRaw = String(form.get("height_cm") ?? "").trim();
  const heightNum = Number(heightRaw);
  const heightCm =
    heightRaw && Number.isFinite(heightNum) && heightNum >= 120 && heightNum <= 230 ? Math.round(heightNum) : null;

  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  const dobDate = dob ? new Date(dob) : null;
  const dobValid = !!dobDate && !Number.isNaN(dobDate.getTime());
  const isAdult = dobValid && dobDate! <= cutoff;

  // undefined means "leave the stored value untouched" (draft with a bad value).
  let relationshipValue: string | null | undefined = relationship;
  let dobValue: string | null | undefined = dob;

  if (draft) {
    if (!relationship) relationshipValue = null;
    else if (!isRelationshipAllowed(relationship, mode, opts.existingRelationship)) relationshipValue = undefined;
    if (!dob) dobValue = null;
    else if (!(dobValid && isAdult)) dobValue = undefined;
    if (brothersMarried != null && (brothers == null || brothersMarried > brothers)) brothersMarried = null;
    if (sistersMarried != null && (sisters == null || sistersMarried > sisters)) sistersMarried = null;
  } else {
    if (mode === "admin" && !fullName) return { ok: false, error: "Full name is required." };
    if (!relationship || !isRelationshipAllowed(relationship, mode, opts.existingRelationship)) {
      return { ok: false, error: "Select a valid relationship." };
    }
    if (mode === "admin") {
      if (!dob || !dobValid) return { ok: false, error: "Enter a valid date of birth." };
      if (!isAdult) return { ok: false, error: "Members must be 18 or older." };
    } else {
      if (dob && !dobValid) return { ok: false, error: "Enter a valid date of birth." };
      if (dobValid && !isAdult) return { ok: false, error: "You must be at least 18 years old to create a profile." };
    }
    if (relationship === "My Son" || relationship === "My Brother") {
      if (gender !== "male") return { ok: false, error: "My Son / My Brother must be Groom (Male)." };
    } else if (relationship === "My Daughter" || relationship === "My Sister") {
      if (gender !== "female") return { ok: false, error: "My Daughter / My Sister must be Bride (Female)." };
    }
    if (religion === "Islam" && !sect) return { ok: false, error: "Sect is required when Religion is Islam." };
    if (country === "Pakistan" && !city) return { ok: false, error: "Current City is required for members in Pakistan." };
    if (country !== "Pakistan" && !currentCityAbroad) {
      return { ok: false, error: "Current City (abroad) is required for overseas members." };
    }
    if (area && !PROFILE_AREA_RE.test(area)) {
      return {
        ok: false,
        error:
          "Location may only contain letters, numbers, spaces, hyphens, slashes, commas, dots, parentheses, ampersands, apostrophes, and Urdu text.",
      };
    }
    if (mobileRaw && !PROFILE_MOBILE_RE.test(mobileRaw)) {
      return {
        ok: false,
        error: "Enter a valid Pakistani number (03XXXXXXXXX or +92...) or international number (+<digits>).",
      };
    }
    if (email && !PROFILE_EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address." };
    if (brothers != null && brothersMarried != null && brothersMarried > brothers) {
      return { ok: false, error: "Brothers Married cannot exceed total Brothers." };
    }
    if (sisters != null && sistersMarried != null && sistersMarried > sisters) {
      return { ok: false, error: "Sisters Married cannot exceed total Sisters." };
    }
    if (!house) return { ok: false, error: "House is required." };
    if (!houseSize) return { ok: false, error: "House Size is required." };
  }

  // Additional Notes from the Partner Preferences section is kept in the
  // existing comments "Requirements" block (ProfileForm already combines it
  // client-side and deletes requirements_text; the Create Full form sends it raw).
  const aboutText = text("comments", 1000);
  const extraNotes = text("requirements_text", 300);
  const commentsValue = extraNotes ? combineProfileComments(aboutText, extraNotes).slice(0, 1000) : aboutText;
  const partnerPreferences = buildPartnerPreferencesFromForm(form);

  const payload: Record<string, unknown> = {
    marital_status: text("marital_status"),
    marriage_timeline: text("marriage_timeline"),
    house_years: years("house_years"),
    city_years: years("city_years"),
    children_details: text("children_details"),
    children_count: count("children_count"),
    full_name: fullName,
    gender,
    height_cm: heightCm,
    complexion: text("complexion"),
    religion,
    sect: religion === "Islam" ? sect : null,
    caste,
    education: text("education"),
    profession: text("profession"),
    monthly_income: text("monthly_income"),
    country,
    province,
    city,
    current_city_abroad: currentCityAbroad,
    home_city: homeCity,
    house,
    house_size: houseSize,
    father_occupation: text("father_occupation"),
    mother_occupation: text("mother_occupation"),
    father_birth_city: text("father_birth_city"),
    mother_birth_city: text("mother_birth_city"),
    brothers,
    sisters,
    brothers_married: brothersMarried,
    sisters_married: sistersMarried,
    disability: text("disability", 10),
    disability_details: text("disability_details", 200),
    photo_privacy: text("photo_privacy") || DEFAULT_PHOTO_PRIVACY,
    comments: commentsValue,
  };
  if (partnerPreferences) payload.partner_preferences = partnerPreferences;

  if (relationshipValue !== undefined) payload.relationship = relationshipValue;
  if (dobValue !== undefined) payload.date_of_birth = dobValue;

  // Draft saves keep the stored value when the typed value is not valid yet.
  if (!(draft && area && !PROFILE_AREA_RE.test(area))) payload.area = area;
  if (!(draft && mobileRaw && !PROFILE_MOBILE_RE.test(mobileRaw))) payload.mobile = mobileRaw;
  if (!(draft && email && !PROFILE_EMAIL_RE.test(email))) payload.email = email;

  return { ok: true, payload };
}
