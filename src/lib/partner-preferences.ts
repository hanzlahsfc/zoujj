import { CASTES, COMPLEXIONS, EDUCATION, HEIGHTS, MARITAL, SECTS } from "./options";

// Structured Partner Preferences stored in profiles.partner_preferences (jsonb).
// Every field is optional: empty / null means "Any / No preference".
// Age, Height and Monthly Income are stored as From-To ranges; Caste, Maslak,
// Education, Marital Status and Complexion are single picks from the dropdowns.

export const ANY_PREFERENCE_LABEL = "Any / No preference";

export type PartnerPreferences = {
  age_min: number | null;
  age_max: number | null;
  height_min_cm: number | null;
  height_max_cm: number | null;
  caste: string | null;
  maslak: string | null;
  education: string | null;
  income_min: number | null;
  income_max: number | null;
  marital_status: string | null;
  complexion: string | null;
};

export const EMPTY_PARTNER_PREFERENCES: PartnerPreferences = {
  age_min: null,
  age_max: null,
  height_min_cm: null,
  height_max_cm: null,
  caste: null,
  maslak: null,
  education: null,
  income_min: null,
  income_max: null,
  marital_status: null,
  complexion: null,
};

const HEIGHT_VALUES = HEIGHTS.map((h) => String(h.cm));
const HEIGHT_LABELS = new Map(HEIGHTS.map((h) => [h.cm, h.label]));

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function pick(v: unknown, options: readonly string[]): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  return (options as readonly string[]).includes(s) ? s : null;
}

function range(min: number | null, max: number | null): [number | null, number | null] {
  if (min != null && max != null && min > max) return [max, min];
  return [min, max];
}

function clampAge(n: number | null): number | null {
  if (n == null) return null;
  if (n < 18 || n > 80) return null;
  return n;
}

function clampIncome(n: number | null): number | null {
  if (n == null) return null;
  if (n < 0 || n > 1e12) return null;
  return n;
}

/** Normalises whatever is stored in profiles.partner_preferences (jsonb object or JSON string). */
export function parseStoredPartnerPreferences(raw: unknown): PartnerPreferences {
  if (!raw) return { ...EMPTY_PARTNER_PREFERENCES };
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      obj = null;
    }
  } else if (typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return { ...EMPTY_PARTNER_PREFERENCES };

  const [age_min, age_max] = range(clampAge(num(obj.age_min)), clampAge(num(obj.age_max)));
  const rawHMin = pick(obj.height_min_cm != null ? String(obj.height_min_cm) : "", HEIGHT_VALUES);
  const rawHMax = pick(obj.height_max_cm != null ? String(obj.height_max_cm) : "", HEIGHT_VALUES);
  const [height_min_cm, height_max_cm] = range(rawHMin ? Number(rawHMin) : null, rawHMax ? Number(rawHMax) : null);
  const [income_min, income_max] = range(clampIncome(num(obj.income_min)), clampIncome(num(obj.income_max)));

  return {
    age_min,
    age_max,
    height_min_cm,
    height_max_cm,
    caste: pick(obj.caste, CASTES),
    maslak: pick(obj.maslak, SECTS),
    education: pick(obj.education, EDUCATION),
    income_min,
    income_max,
    marital_status: pick(obj.marital_status, MARITAL),
    complexion: pick(obj.complexion, COMPLEXIONS),
  };
}

/** Reads the pref_* fields of a profile form. Returns undefined when the form has no preference fields. */
export function buildPartnerPreferencesFromForm(form: FormData): PartnerPreferences | undefined {
  const keys = [
    "pref_age_min", "pref_age_max", "pref_height_min", "pref_height_max", "pref_caste",
    "pref_maslak", "pref_education", "pref_income_min", "pref_income_max",
    "pref_marital_status", "pref_complexion",
  ];
  if (!keys.some((k) => form.has(k))) return undefined;

  const [age_min, age_max] = range(clampAge(num(form.get("pref_age_min"))), clampAge(num(form.get("pref_age_max"))));
  const rawHMin = pick(form.get("pref_height_min"), HEIGHT_VALUES);
  const rawHMax = pick(form.get("pref_height_max"), HEIGHT_VALUES);
  const [height_min_cm, height_max_cm] = range(rawHMin ? Number(rawHMin) : null, rawHMax ? Number(rawHMax) : null);
  const [income_min, income_max] = range(clampIncome(num(form.get("pref_income_min"))), clampIncome(num(form.get("pref_income_max"))));

  return {
    age_min,
    age_max,
    height_min_cm,
    height_max_cm,
    caste: pick(form.get("pref_caste"), CASTES),
    maslak: pick(form.get("pref_maslak"), SECTS),
    education: pick(form.get("pref_education"), EDUCATION),
    income_min,
    income_max,
    marital_status: pick(form.get("pref_marital_status"), MARITAL),
    complexion: pick(form.get("pref_complexion"), COMPLEXIONS),
  };
}

const inr = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

/** Human-readable lines for the profile page / PDF; empty array when nothing is chosen. */
export function formatPartnerPreferences(raw: unknown): string[] {
  const p = parseStoredPartnerPreferences(raw);
  const lines: string[] = [];

  if (p.age_min != null || p.age_max != null) {
    lines.push(`Age: ${p.age_min != null ? p.age_min : "Any"} - ${p.age_max != null ? p.age_max : "Any"} years`);
  }
  if (p.height_min_cm != null || p.height_max_cm != null) {
    const lo = p.height_min_cm != null ? HEIGHT_LABELS.get(p.height_min_cm) ?? `${p.height_min_cm} cm` : "Any";
    const hi = p.height_max_cm != null ? HEIGHT_LABELS.get(p.height_max_cm) ?? `${p.height_max_cm} cm` : "Any";
    lines.push(`Height: ${lo} - ${hi}`);
  }
  if (p.caste) lines.push(`Caste: ${p.caste}`);
  if (p.maslak) lines.push(`Maslak: ${p.maslak}`);
  if (p.education) lines.push(`Education: ${p.education}`);
  if (p.income_min != null || p.income_max != null) {
    lines.push(`Monthly Income: ${p.income_min != null ? inr(p.income_min) : "Any"} - ${p.income_max != null ? inr(p.income_max) : "Any"}`);
  }
  if (p.marital_status) lines.push(`Marital Status: ${p.marital_status}`);
  if (p.complexion) lines.push(`Complexion: ${p.complexion}`);
  return lines;
}

/**
 * Requirements card text for the profile PDF: structured partner preferences
 * followed by the Additional Notes stored in the comments Requirements block.
 */
export function formatRequirementsText(raw: unknown, notes?: string | null): string {
  const lines = formatPartnerPreferences(raw);
  const extra = (notes ?? "").trim();
  if (extra) lines.push(extra);
  return lines.join("\n");
}
