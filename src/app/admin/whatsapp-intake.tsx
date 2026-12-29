"use client";

// Plain-text WhatsApp intake for the admin "Create Full Profile" flow.
// Staff copy the bilingual template below to the applicant, then paste the
// reply back here. Parsing only fills (local) form state - nothing is
// submitted, no account is created, and nothing is sent.

import { useState } from "react";
import {
  CASTES,
  CHILDREN_DETAILS,
  COMPLEXIONS,
  COUNTRIES,
  COUNTRY_SCOPES,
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
} from "@/lib/options";

type FieldDef = { key: string; label: string; hint?: string };

// One line per field. The applicant keeps the label and writes after the
// colon. Hints in parentheses are placeholders and are ignored if left as-is.
export const WHATSAPP_FIELDS: FieldDef[] = [
  { key: "full_name", label: "Name / نام" },
  { key: "gender", label: "Gender / جنس", hint: "Male / Female" },
  { key: "date_of_birth", label: "Date of Birth / تاریخ پیدائش", hint: "YYYY-MM-DD" },
  { key: "relationship", label: "Profile for / رشتہ", hint: "Myself / My Son / My Daughter / My Client" },
  { key: "marital_status", label: "Marital Status / ازدواجی حیثیت", hint: "First Marriage / Second Marriage" },
  { key: "children_details", label: "Children Details / بچوں کی تفصیل", hint: "No Children / Has Children" },
  { key: "children_count", label: "Number of Children / بچوں کی تعداد" },
  { key: "marriage_timeline", label: "Marriage Timeline / شادی کا ارادہ", hint: "e.g. Within 6 Months to 1 Year" },
  { key: "height_cm", label: "Height / قد", hint: "5'8\" or 173 cm" },
  { key: "complexion", label: "Complexion / رنگت", hint: "Fair / Wheatish / Dusky / Dark" },
  { key: "religion", label: "Religion / مذہب" },
  { key: "sect", label: "Sect / مسلک", hint: "only if Islam" },
  { key: "caste", label: "Caste / ذات", hint: "e.g. Arain, Jutt, Rajput" },
  { key: "education", label: "Education / تعلیم" },
  { key: "profession", label: "Profession / پیشہ" },
  { key: "monthly_income", label: "Monthly Income / ماہانہ آمدنی", hint: "e.g. Rs. 50,000 - 100,000" },
  { key: "country_scope", label: "Country / ملک", hint: "Pakistan or Overseas / International" },
  { key: "province", label: "Province / صوبہ", hint: "if Pakistan" },
  { key: "home_city", label: "Home City / آبائی شہر", hint: "if Pakistan" },
  { key: "city", label: "Current City / موجودہ شہر", hint: "if Pakistan" },
  { key: "country", label: "Overseas Country / بیرون ملک", hint: "if overseas" },
  { key: "current_city_abroad", label: "Current City Abroad / بیرون ملک شہر", hint: "if overseas" },
  { key: "area", label: "General Area / Location / علاقہ" },
  { key: "house", label: "House / گھر", hint: "Own / Rent / Flat / Others" },
  { key: "house_size", label: "House Size / گھر کا سائز", hint: "e.g. 5 Marla" },
  { key: "house_years", label: "Years at this address / اس پتے پر برس" },
  { key: "city_years", label: "Years in this city / اس شہر میں برس" },
  { key: "father_occupation", label: "Father Occupation / والد کا پیشہ" },
  { key: "mother_occupation", label: "Mother Occupation / والدہ کا پیشہ" },
  { key: "father_birth_city", label: "Father Birth City / والد کا آبائی شہر" },
  { key: "mother_birth_city", label: "Mother Birth City / والدہ کا آبائی شہر" },
  { key: "brothers", label: "Brothers / بھائی" },
  { key: "sisters", label: "Sisters / بہنیں" },
  { key: "brothers_married", label: "Married Brothers / شادی شدہ بھائی" },
  { key: "sisters_married", label: "Married Sisters / شادی شدہ بہنیں" },
  { key: "mobile", label: "Mobile / موبائل", hint: "03xx-xxxxxxx" },
  { key: "contact_email", label: "Contact Email / ای میل" },
  { key: "disability", label: "Disability / Health Issue / معذوری", hint: "Yes / No" },
  { key: "disability_details", label: "Disability Details / تفصیل" },
  { key: "photo_privacy", label: "Photo Privacy / تصویر کی رازداری", hint: "Visible to all / Visible only after I accept a request / Blurred until I accept a request" },
  { key: "comments", label: "Comments / Bio / تعارف" },
  { key: "is_visible", label: "Show in Directory / ڈائریکٹری میں دکھائیں", hint: "Yes / No" },
];

// Optional part of the same WhatsApp form: partner preferences (stored in
// profiles.partner_preferences as structured JSON, not mixed with the
// applicant's own details).
export const PREF_WHATSAPP_FIELDS: FieldDef[] = [
  { key: "pref_age", label: "Partner Age (From - To) / عمر", hint: "e.g. 25 - 35" },
  { key: "pref_height", label: "Partner Height (From - To) / قد", hint: "e.g. 5'2\" - 6'0\"" },
  { key: "pref_caste", label: "Partner Caste / ذات", hint: "or Any" },
  { key: "pref_maslak", label: "Partner Maslak / مسلک", hint: "or Any" },
  { key: "pref_education", label: "Partner Education / تعلیم", hint: "or Any" },
  { key: "pref_income", label: "Partner Monthly Income (From - To) / ماہانہ آمدنی", hint: "e.g. Rs. 50,000 - 200,000" },
  { key: "pref_marital_status", label: "Partner Marital Status / ازدواجی حیثیت", hint: "First Marriage / Second Marriage / Any" },
  { key: "pref_complexion", label: "Partner Complexion / رنگت", hint: "Fair / Wheatish / Dusky / Dark / Any" },
  { key: "pref_notes", label: "Additional Notes / اضافی نوٹ" },
];

const ALL_CITIES = [...new Set(Object.values(PROVINCE_CITIES).flat())].sort();
const PARENT_BIRTH_CITIES = [...ALL_CITIES, "Other / Abroad"];

// A few common Urdu spellings so an Urdu reply can still fill the city selects.
const URDU_CITY_ALIASES: Record<string, string> = Object.fromEntries(
  ([
    ["لاہور", "Lahore"],
    ["کراچی", "Karachi"],
    ["اسلام آباد", "Islamabad"],
    ["راولپنڈی", "Rawalpindi"],
    ["فیصل آباد", "Faisalabad"],
    ["ملتان", "Multan"],
    ["پشاور", "Peshawar"],
    ["کوئٹہ", "Quetta"],
    ["سیالکوٹ", "Sialkot"],
    ["گوجرانوالہ", "Gujranwala"],
    ["حیدرآباد", "Hyderabad"],
    ["بہاولپور", "Bahawalpur"],
    ["جہلم", "Jhelum"],
    ["سرگودھا", "Sargodha"],
    ["ایبٹ آباد", "Abbottabad"],
    ["سکھر", "Sukkur"],
    ["میرپور", "Mirpur"],
    ["مظفرآباد", "Muzaffarabad"],
  ] as const).map(([ur, en]) => [norm(ur), en]),
);

export function buildWhatsAppTemplate(): string {
  return [
    "# Zoujj profile form / زوج پروفائل فارم",
    "# Please write your answer after each colon and send this message back. Keep the labels. / ہر سطر میں کولن کے بعد اپنی معلومات لکھیں اور یہی پیغام واپس بھیجیں۔",
    "",
    ...WHATSAPP_FIELDS.map((f) => `${f.label}:${f.hint ? ` (${f.hint})` : ""}`),
    "",
    "# Partner Preferences / شریک حیات کی ترجیحات (optional - leave blank or write Any) / اختیاری",
    ...PREF_WHATSAPP_FIELDS.map((f) => `${f.label}:${f.hint ? ` (${f.hint})` : ""}`),
  ].join("\n");
}

// ---------- tolerant label / value matching ----------

const EXTRA_ALIASES: Record<string, string[]> = {
  full_name: ["name", "applicant name", "candidate name", "پورا نام", "نام"],
  gender: ["sex"],
  date_of_birth: ["dob", "birth date", "پیدائش کی تاریخ"],
  relationship: ["relation", "profile for", "proposal required from", "proposal for", "required from", "رشتہ"],
  marital_status: ["marital", "marriage status", "شادی شدہ"],
  children_details: ["children", "kids", "بچوں کی تفصیل"],
  children_count: ["number of children", "kids count", "بچوں کی تعداد"],
  marriage_timeline: ["timeline", "marriage plan", "شادی کا ارادہ"],
  height_cm: ["height", "hight", "قد"],
  complexion: ["colour", "color", "رنگت"],
  sect: ["مسلک", "maslak"],
  caste: ["cast", "caste", "biradari", "zaat", "zat", "ذات", "برادری"],
  education: ["qualification", "degree", "تعلیم"],
  profession: ["occupation", "job", "work", "nature of job", "rank position", "position", "designation", "پیشہ"],
  monthly_income: ["income", "salary", "آمدنی", "ماہانہ آمدنی"],
  country_scope: ["country", "residence country", "nationality", "ملک"],
  province: ["صوبہ"],
  home_city: ["native city", "home town", "آبائی شہر"],
  city: ["current city", "city", "موجودہ شہر", "شہر"],
  country: ["overseas country", "country abroad", "بیرون ملک"],
  current_city_abroad: ["city abroad", "بیرون ملک شہر"],
  area: ["area", "location", "current address", "علاقہ", "پتہ"],
  house: ["residence", "home own or rental", "own or rental", "home", "گھر"],
  house_size: ["plot size", "size", "گھر کا سائز"],
  house_years: ["years at address", "اس پتے پر برس"],
  city_years: ["years in city", "اس شہر میں برس"],
  father_occupation: ["father job", "father occupation", "father s occupation", "father", "والد کا پیشہ"],
  mother_occupation: ["mother job", "mother occupation", "mother s occupation", "mother", "والدہ کا پیشہ"],
  father_birth_city: ["father city", "father birth city", "والد کا آبائی شہر"],
  mother_birth_city: ["mother city", "mother birth city", "والدہ کا آبائی شہر"],
  mobile: ["phone", "mobile number", "whatsapp", "موبائل", "فون"],
  contact_email: ["email", "ای میل"],
  disability: ["health issue", "بیماری", "معذوری"],
  disability_details: ["تفصیل"],
  photo_privacy: ["photo", "تصویر کی رازداری"],
  comments: ["bio", "about", "تعارف", "تفصیلات"],
  is_visible: ["directory", "show in directory", "ڈائریکٹری"],
};

const ALIASES = new Map<string, string[]>(
  WHATSAPP_FIELDS.map((f) => [
    f.key,
    [...f.label.split("/"), ...(EXTRA_ALIASES[f.key] ?? [])].map(norm).filter(Boolean),
  ]),
);

const PREF_EXTRA_ALIASES: Record<string, string[]> = {
  pref_age: ["partner age", "preference age", "age preference", "age from to"],
  pref_height: ["partner height", "preference height", "height preference", "height from to"],
  pref_caste: ["partner caste", "preference caste", "caste preference"],
  pref_maslak: ["partner maslak", "preference maslak", "maslak preference", "partner sect", "preference sect", "sect preference"],
  pref_education: ["partner education", "preference education", "education preference"],
  pref_income: ["partner monthly income", "partner income", "preference income", "income preference", "monthly income preference"],
  pref_marital_status: ["partner marital status", "preference marital status", "marital status preference"],
  pref_complexion: ["partner complexion", "preference complexion", "complexion preference"],
  pref_notes: ["additional notes", "additional note", "extra notes", "preference notes", "partner preferences notes"],
};

const PREF_ALIASES = new Map<string, string[]>(
  PREF_WHATSAPP_FIELDS.map((f) => [
    f.key,
    [...f.label.split("/"), ...(PREF_EXTRA_ALIASES[f.key] ?? [])].map(norm).filter(Boolean),
  ]),
);

function toLatinDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function norm(s: string): string {
  return toLatinDigits(s)
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآٱ]/g, "ا")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenRun(hay: string[], needle: string[]): boolean {
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function matchField(label: string): FieldDef | null {
  const n = norm(label);
  if (!n) return null;
  const tokens = n.split(" ");
  let best: FieldDef | null = null;
  let bestScore = 0;
  for (const f of WHATSAPP_FIELDS) {
    for (const alias of ALIASES.get(f.key) ?? []) {
      const aTokens = alias.split(" ");
      let score = 0;
      if (alias === n) score = 1000 + aTokens.length;
      else if (tokenRun(tokens, aTokens)) score = 100 + aTokens.length * 2 - Math.abs(tokens.length - aTokens.length);
      if (score > bestScore) { bestScore = score; best = f; }
    }
  }
  // "Father Name" / "Wife Name" are not fields in this form and must not
  // overwrite the applicant's own name.
  if (best?.key === "full_name" && /father|mother|husband|wife|والد|والدہ|شوہر|بیوی/.test(n)) return null;
  return best;
}

function matchPrefField(label: string): FieldDef | null {
  const n = norm(label);
  if (!n) return null;
  const tokens = n.split(" ");
  let best: FieldDef | null = null;
  let bestScore = 0;
  for (const f of PREF_WHATSAPP_FIELDS) {
    for (const alias of PREF_ALIASES.get(f.key) ?? []) {
      const aTokens = alias.split(" ");
      let score = 0;
      if (alias === n) score = 1000 + aTokens.length;
      else if (tokenRun(tokens, aTokens)) score = 100 + aTokens.length * 2 - Math.abs(tokens.length - aTokens.length);
      if (score > bestScore) { bestScore = score; best = f; }
    }
  }
  return best;
}

function cleanValue(v: string): string {
  return v
    .replace(/\u200b/g, "")
    .replace(/^[\s*•\-–—>]+/, "")
    .replace(/\s+(?:mather|mother|father)\s+occupation\s*:?\s*$/i, "")
    .replace(/[\s*]+$/, "")
    .replace(/^["“”']+|["“”']+$/g, "")
    .trim();
}

function exactOption(v: string, options: readonly string[]): string | null {
  const n = norm(v);
  if (!n) return null;
  for (const o of options) {
    const parts = [o, ...o.split("/"), o.split("(")[0]];
    if (parts.some((p) => norm(p) === n)) return o;
  }
  return null;
}

function firstNumber(v: string): number | null {
  const m = toLatinDigits(v).match(
    /\d[\d,]*(?:\.\d+)?\s*(?:(k|m|lakh|lac|million|billion)\b|(ہزار|لاکھ|ملین))?/i,
  );
  if (!m) return null;
  let n = parseFloat(m[0].replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n)) return null;
  const suffix = (m[1] ?? m[2] ?? "").toLowerCase();
  if (suffix === "k" || suffix === "ہزار") n *= 1_000;
  else if (suffix === "lakh" || suffix === "lac" || suffix === "لاکھ") n *= 100_000;
  else if (suffix === "m" || suffix === "million" || suffix === "ملین") n *= 1_000_000;
  else if (suffix === "billion") n *= 1_000_000_000;
  return Number.isFinite(n) ? n : null;
}

const CASTE_ALIASES: Record<string, string> = {
  arien: "Arain",
  arain: "Arain",
  rajpoot: "Rajput",
  rajput: "Rajput",
  jutt: "Jat",
  jatt: "Jat",
  jat: "Jat",
  gujjar: "Gujjar",
  gujjer: "Gujjar",
  awan: "Awan",
  syed: "Syed",
  siddiqui: "Siddiqui",
  qureshi: "Qureshi",
  malik: "Malik",
  mughal: "Mughal",
  sheikh: "Sheikh",
  shaikh: "Sheikh",
  ansari: "Ansari",
  baloch: "Baloch",
  memon: "Memon",
  abbasi: "Abbasi",
};

function parseCaste(v: string): string {
  const exact = exactOption(v, CASTES);
  if (exact) return exact;
  const n = norm(v);
  const first = n.split(" ").find(Boolean) ?? "";
  if (CASTE_ALIASES[first]) return CASTE_ALIASES[first];
  const partial = CASTES.find((c) => norm(c).split(" ")[0] === first);
  return partial ?? v.slice(0, 80);
}

function wholeCount(v: string, min: number, max: number): string | null {
  const n = norm(v);
  if (/none|no one|zero|nil|nill|کوئی نہیں|صفر/.test(n)) return min === 0 ? "0" : null;
  const num = firstNumber(v);
  if (num === null || !Number.isInteger(num) || num < min || num > max) return null;
  return String(num);
}

function yesNo(v: string): "yes" | "no" | null {
  const n = norm(v);
  if (/\b(yes|y|true)\b/.test(n) || /ہاں|جی ہاں|بالکل/.test(n)) return "yes";
  if (/\b(no|n|false|none)\b/.test(n) || /نہیں|نہ/.test(n)) return "no";
  return null;
}

function matchCity(v: string, allowed: readonly string[]): string | null {
  const raw = norm(v).replace(/\b(city|شہر)\b/g, "").trim();
  if (!raw) return null;
  const n = URDU_CITY_ALIASES[raw] ? norm(URDU_CITY_ALIASES[raw]) : raw;
  const exact = allowed.find((c) => norm(c) === n);
  if (exact) return exact;
  const candidates = allowed.filter((c) => {
    const cn = norm(c);
    return cn.startsWith(n) || n.startsWith(cn);
  });
  return candidates.length === 1 ? candidates[0] : null;
}

function parseDob(v: string): string | null {
  const s = toLatinDigits(v).trim();
  const valid = (y: number, m: number, d: number) => {
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return valid(+m[3], +m[2], +m[1]);
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const named = norm(s);
  const idx = months.findIndex((name) => named.includes(name.slice(0, 3)));
  if (idx >= 0) {
    const nums = named.match(/\d+/g) ?? [];
    const year = nums.find((x) => x.length === 4);
    const day = nums.find((x) => x.length <= 2);
    if (year && day) return valid(+year, idx + 1, +day);
  }
  return null;
}

function parseHeight(v: string): number | null {
  const s = toLatinDigits(v).toLowerCase();
  let cm: number | null = null;
  const ft = s.match(/(\d)\s*(?:'|’|ft|feet|foot|فٹ)\s*(\d{1,2})?/);
  const dash = s.match(/^\s*([4-7])\s*[-–—]\s*(\d{1,2})\b/);
  if (ft) {
    cm = Math.round((+ft[1] * 12 + (+ft[2] || 0)) * 2.54);
  } else if (dash) {
    cm = Math.round((+dash[1] * 12 + +dash[2]) * 2.54);
  } else if (/cm|سینٹی/.test(s)) {
    cm = firstNumber(s);
  } else {
    const num = firstNumber(s);
    if (num !== null) {
      if (num >= 120) cm = num;
      else if (num >= 4 && num <= 7) {
        const whole = Math.floor(num);
        const inch = Math.round((num - whole) * 10);
        cm = Math.round((whole * 12 + inch) * 2.54);
      }
    }
  }
  if (!cm) return null;
  let best = HEIGHTS[0].cm;
  for (const h of HEIGHTS) if (Math.abs(h.cm - cm) < Math.abs(best - cm)) best = h.cm;
  return Math.abs(best - cm) <= 10 ? best : null;
}

type Resolved = { value?: string; reason?: string };

function resolveValue(key: string, v: string): Resolved {
  const n = norm(v);

  switch (key) {
    case "full_name":
      return { value: v.slice(0, 80) };

    case "gender":
      if (n === "m") return { value: "male" };
      if (n === "f") return { value: "female" };
      if (/female|bride|woman|girl|عورت|خاتون|لڑکی|دلہن/.test(n)) return { value: "female" };
      if (/male|groom|\bman\b|\bboy\b|مرد|لڑکا|دولہا/.test(n)) return { value: "male" };
      return { reason: "expected Male or Female" };

    case "date_of_birth": {
      const iso = parseDob(v);
      return iso ? { value: iso } : { reason: "date not recognised (use YYYY-MM-DD)" };
    }

    case "relationship": {
      const o = exactOption(v, ADMIN_RELATIONSHIPS);
      if (o) return { value: o };
      if (/client|کلائنٹ/.test(n)) return { value: "My Client" };
      if (/son|بیٹا|بیٹے/.test(n)) return { value: "My Son" };
      if (/daughter|بیٹی/.test(n)) return { value: "My Daughter" };
      if (/brother|بھائی/.test(n)) return { value: "My Brother" };
      if (/sister|بہن/.test(n)) return { value: "My Sister" };
      if (/friend|دوست/.test(n)) return { value: "My Friend" };
      if (/relative|رشتہ دار/.test(n)) return { value: "My Relative" };
      if (/self|myself|خود|اپنے لیے/.test(n)) return { value: "Myself" };
      return { reason: "expected Myself / My Son / My Daughter / etc." };
    }

    case "marital_status": {
      const o = exactOption(v, MARITAL);
      if (o) return { value: o };
      if (/first|never|single|unmarried|کنوار|غیر شادی شدہ/.test(n)) return { value: "First Marriage" };
      if (/second|divorc|widow|separat|other|طلاق|بیوہ|علیحدہ/.test(n)) return { value: "Second Marriage" };
      return { reason: "expected First Marriage / Second Marriage" };
    }

    case "children_details": {
      const o = exactOption(v, CHILDREN_DETAILS);
      if (o) return { value: o };
      if (/no child|no kids|\bnone\b|کوئی بچہ نہیں|بچے نہیں|اولاد نہیں/.test(n)) return { value: CHILDREN_DETAILS[0] };
      if (/not living|نہیں رہتے|الگ رہتے/.test(n)) return { value: CHILDREN_DETAILS[2] };
      if (/has child|children|بچے ہیں|اولاد ہے/.test(n)) return { value: CHILDREN_DETAILS[1] };
      return { reason: "expected No Children or Has Children" };
    }

    case "children_count": {
      const c = wholeCount(v, 1, 10);
      return c ? { value: c } : { reason: "expected a number from 1 to 10" };
    }

    case "marriage_timeline": {
      const o = exactOption(v, MARRIAGE_TIMELINES);
      if (o) return { value: o };
      if (/month|ماہ/.test(n)) {
        const nums = (n.match(/\d+/g) ?? []).map(Number);
        if (/year|سال/.test(n) && nums.includes(6)) return { value: MARRIAGE_TIMELINES[1] };
        if (nums.length >= 2 && nums[0] === 1 && nums[1] === 6) return { value: MARRIAGE_TIMELINES[0] };
        if (nums.includes(6)) return { value: MARRIAGE_TIMELINES[0] };
        return { value: MARRIAGE_TIMELINES[0] };
      }
      if (/year|سال/.test(n)) {
        const nums = (n.match(/\d+/g) ?? []).map(Number);
        if (nums.includes(2)) return { value: MARRIAGE_TIMELINES[2] };
        return { value: MARRIAGE_TIMELINES[1] };
      }
      if (/soon|asap|جلد/.test(n)) return { value: MARRIAGE_TIMELINES[0] };
      return { value: v.slice(0, 80) };
    }

    case "height_cm": {
      const cm = parseHeight(v);
      return cm ? { value: String(cm) } : { reason: "height not recognised (use 5'8\" or 173 cm)" };
    }

    case "complexion": {
      const o = exactOption(v, COMPLEXIONS);
      if (o) return { value: o };
      if (/fair|light|گورا|گوری/.test(n)) return { value: COMPLEXIONS[0] };
      if (/wheat|medium|گندمی/.test(n)) return { value: COMPLEXIONS[1] };
      if (/dusk|olive|سانولا|سانولی/.test(n)) return { value: COMPLEXIONS[2] };
      if (/dark|گہرا|گہری/.test(n)) return { value: COMPLEXIONS[3] };
      return { reason: "expected Fair / Wheatish / Dusky / Dark" };
    }

    case "religion": {
      const o = exactOption(v, RELIGIONS);
      if (o) return { value: o };
      if (/no religion|atheist|agnostic|none|بے دین|ملحد/.test(n)) return { value: "No religion" };
      if (/islam|muslim|اسلام|مسلمان/.test(n)) return { value: "Islam" };
      if (/christ|عیسائی|مسیحی/.test(n)) return { value: "Christianity" };
      if (/hindu|ہندو/.test(n)) return { value: "Hinduism" };
      if (/sikh|سکھ/.test(n)) return { value: "Sikhism" };
      if (/jew|یہودی/.test(n)) return { value: "Judaism" };
      if (/buddh|بدھ/.test(n)) return { value: "Buddhism" };
      return { reason: "religion not recognised" };
    }

    case "sect": {
      const o = exactOption(v, SECTS);
      if (o) return { value: o };
      if (/barelvi|بریلوی/.test(n)) return { value: SECTS[0] };
      if (/deobandi|دیوبندی/.test(n)) return { value: SECTS[1] };
      if (/ahl e hadith|ahle hadith|اہل حدیث/.test(n)) return { value: SECTS[2] };
      if (/shia|شیعہ|تشیع/.test(n)) return { value: SECTS[3] };
      if (/other|دیگر/.test(n)) return { value: "Other" };
      return { reason: "sect not recognised" };
    }

    case "caste":
      return { value: parseCaste(v) };

    case "education": {
      const o = exactOption(v, EDUCATION);
      if (o) return { value: o };
      const rules: [RegExp, string][] = [
        [/ph d|doctorate|پی ایچ ڈی|ڈاکٹریٹ/, "Doctorate / Ph.D."],
        [/mphil|m phil|m\.phil|ایم فل/, "M.Phil"],
        [/mbbs|medical|medicine|ایم بی بی ایس|میڈیکل/, "Medical Sciences"],
        [/ll b|ll m|law|وکیل|قانون/, "Law (LL.B/LL.M)"],
        [/acca|chartered|ca\b|چارٹرڈ/, "Chartered Accountant (CA/ACCA)"],
        [/aalim|alima|hafiz|qari|islamic|اسلامی|عالم|عالمہ|حافظ|قاری|دینی/, "Islamic / Aalimah Studies"],
        [/master|msc|m sc|mba|\bma\b|\bm a\b|ماسٹر/, "Masters"],
        [/bachelor|\bba\b|\bbs\b|\bb a\b|\bb s\b|bsc|b sc|graduat|بیچلر|گریجویشن/, "Bachelors"],
        [/intermediate|high school|fsc|f sc|hssc|\bfa\b|\bf a\b|انٹرمیڈیٹ/, "High School / Intermediate"],
        [/matric|میٹرک/, "Matric or below"],
        [/primary|پرائمری/, "Primary School"],
        [/diploma|technical|ڈپلومہ|ٹیکنیکل/, "Technical Diploma"],
        [/other|دیگر/, "Other"],
      ];
      for (const [re, value] of rules) if (re.test(n)) return { value };
      return { value: v.slice(0, 80) }; // SelectOther shows "Other" + this text
    }

    case "profession": {
      const o = exactOption(v, PROFESSIONS);
      if (o) return { value: o };
      const rules: [RegExp, string][] = [
        [/doctor|health|nurse|physician|ڈاکٹر|طبیب|نرس/, "Doctor / Healthcare Professional"],
        [/engineer|انجینئر/, "Engineer"],
        [/software|information technology|\bit\b|developer|programmer|کمپیوٹر|سافٹ ویئر/, "IT & Software Professional"],
        [/teach|teacher|educator|professor|lecturer|استاد|ٹیچر|معلم/, "Educator / Teacher / Academician"],
        [/lawyer|advocate|legal|وکیل|قانون/, "Legal Professional / Lawyer"],
        [/banker|bank|finance|بینک/, "Banker / Finance Professional"],
        [/call center|\bbpo\b|کال سینٹر/, "Call Center / BPO Professional"],
        [/army|armed forces|military|police|فوج|پولیس|آرمی/, "Armed Forces / Law Enforcement"],
        [/aviation|pilot|پائلٹ|ایوی ایشن/, "Aviation Professional"],
        [/real estate|construction|property|بلڈر|تعمیرات/, "Real Estate & Construction"],
        [/freelanc|digital|فری لانس/, "Freelancer / Digital Specialist"],
        [/media|creative|designer|journalist|میڈیا|صحافی/, "Media & Creative Professional"],
        [/government|civil service|سرکاری|حکومت/, "Government Civil Services"],
        [/student|studying|\bstudy\b|طالب علم|طالبہ|اسٹوڈنٹ/, "Student"],
        [/business owner|entrepreneur|businessman|business|owner|کاروبار|تاجر|بزنس/, "Business Owner / Entrepreneur"],
        [/manager|executive|منیجر|ایگزیکٹو/, "Business Executive / Manager"],
        [/homemaker|housewife|گھریلو|خاتون خانہ/, "Homemaker"],
        [/student|طالب علم|طالبہ|اسٹوڈنٹ/, "Student"],
        [/other|دیگر/, "Other"],
      ];
      for (const [re, value] of rules) if (re.test(n)) return { value };
      return { value: v.slice(0, 80) }; // SelectOther shows "Other" + this text
    }

    case "monthly_income": {
      const o = exactOption(v, INCOMES);
      if (o) return { value: o };
      if (/prefer|not say|نہیں بتانا|بتانا نہیں/.test(n)) return { value: "Prefer not to say" };
      if (/^(nil|nill|none|no income|zero|0)$/.test(n)) return { value: "Prefer not to say" };
      if (/^other\b|دیگر/.test(n)) return { value: "Other" };
      const num = firstNumber(v);
      if (num !== null) {
        if (num < 50000) return { value: INCOMES[0] };
        if (num < 100000) return { value: INCOMES[1] };
        if (num < 200000) return { value: INCOMES[2] };
        if (num < 500000) return { value: INCOMES[3] };
        if (num < 1000000) return { value: INCOMES[4] };
        return { value: INCOMES[5] };
      }
      return { value: v.slice(0, 80) }; // SelectOther shows "Other" + this text
    }

    case "country_scope": {
      const o = exactOption(v, COUNTRY_SCOPES);
      if (o) return { value: o };
      if (/pakistan|پاکستان/.test(n)) return { value: "Pakistan" };
      if (/overseas|international|abroad|بیرون ملک|بیرون/.test(n)) return { value: "Overseas / International" };
      return { reason: "expected Pakistan or Overseas / International" };
    }

    case "province": {
      const o = exactOption(v, PROVINCES);
      if (o) return { value: o };
      const rules: [RegExp, string][] = [
        [/punjab|پنجاب/, "Punjab"],
        [/sindh|سندھ/, "Sindh"],
        [/khyber|kpk|خیبر|پختونخوا/, "Khyber Pakhtunkhwa"],
        [/baloch|بلوچ/, "Balochistan"],
        [/gilgit|گلگت|baltistan|بلتستان/, "Gilgit Baltistan"],
        [/kashmir|کشمیر/, "Azad Jammu and Kashmir"],
        [/islamabad|اسلام آباد/, "Islamabad Capital Territory"],
      ];
      for (const [re, value] of rules) if (re.test(n)) return { value };
      return { reason: "province not recognised" };
    }

    case "home_city": {
      const city = matchCity(v, ALL_CITIES);
      return city ? { value: city } : { reason: "city not recognised" };
    }

    case "city": {
      const city = matchCity(v, ALL_CITIES);
      return city ? { value: city } : { reason: "city not recognised" };
    }

    case "country": {
      const o = exactOption(v, COUNTRIES);
      if (o) return { value: o };
      const exact = COUNTRIES.find((c) => norm(c.replace(/[^\x20-\x7E]/g, "")) === n);
      if (exact) return { value: exact };
      const cands = COUNTRIES.filter((c) => {
        const latin = norm(c.replace(/[^\x20-\x7E]/g, ""));
        return tokenRun(latin.split(" "), n.split(" "));
      });
      if (cands.length) return { value: cands.sort((a, b) => a.length - b.length)[0] };
      return { reason: "country not recognised" };
    }

    case "current_city_abroad":
      return { value: v.slice(0, 60) };

    case "area":
      return { value: v.slice(0, 60) };

    case "house": {
      const o = exactOption(v, HOUSES);
      if (o) return { value: o };
      if (/^others?\b/i.test(n)) {
        const rest = v.replace(/^others?\s*[:\-\u2013]?\s*/i, "").trim();
        return { value: (rest || "Others").slice(0, 60) };
      }
      if (/\bown\b/.test(n)) return { value: "Own" };
      if (/\brent\b/.test(n)) return { value: "Rent" };
      if (/\bflat\b|apartment/.test(n)) return { value: "Flat" };
      // Admin-only free text such as "Government Provided" / "Company Provided".
      return { value: v.slice(0, 60) };
    }

    case "house_size": {
      const o = exactOption(v, HOUSE_SIZES);
      if (o) return { value: o };
      const num = firstNumber(v);
      if (num !== null && /kanal|کنال/.test(n)) {
        return { value: num >= 2 ? "2 Kanal or more" : "1 Kanal" };
      }
      if (num !== null && /marla|مرلہ/.test(n)) {
        if (num <= 3) return { value: "3 Marla" };
        if (num <= 5) return { value: "5 Marla" };
        if (num <= 7) return { value: "7 Marla" };
        if (num <= 10) return { value: "10 Marla" };
        if (num <= 20) return { value: "1 Kanal" };
        return { value: "2 Kanal or more" };
      }
      return { value: v.slice(0, 80) }; // SelectOther shows "Other" + this text
    }

    case "house_years":
    case "city_years": {
      const c = wholeCount(v, 0, 100);
      return c ? { value: c } : { reason: "expected a number of years (0-100)" };
    }

    case "father_occupation":
    case "mother_occupation":
      return { value: v.slice(0, 60) };

    case "father_birth_city":
    case "mother_birth_city": {
      if (/abroad|other|بیرون ملک|دیگر/.test(n)) return { value: "Other / Abroad" };
      const city = matchCity(v, PARENT_BIRTH_CITIES);
      return city ? { value: city } : { reason: "city not recognised" };
    }

    case "brothers":
    case "sisters":
    case "brothers_married":
    case "sisters_married": {
      const c = wholeCount(v, 0, 6);
      return c !== null ? { value: c } : { reason: "expected a number from 0 to 6" };
    }

    case "mobile": {
      const phone = v.replace(/[^\d+]/g, "");
      const digits = phone.replace(/\D/g, "");
      return digits.length >= 7 ? { value: phone.slice(0, 20) } : { reason: "phone number not recognised" };
    }

    case "contact_email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { value: v } : { reason: "email not recognised" };

    case "disability": {
      const yn = yesNo(v);
      return yn ? { value: yn === "yes" ? "Yes" : "No" } : { reason: "expected Yes or No" };
    }

    case "disability_details":
      return { value: v.slice(0, 200) };

    case "photo_privacy": {
      const o = exactOption(v, PHOTO_PRIVACY);
      if (o) return { value: o };
      if (/blur|دھندل/.test(n)) return { value: PHOTO_PRIVACY[2] };
      if (/\ball\b|everyone|public|سب|تمام/.test(n)) return { value: PHOTO_PRIVACY[0] };
      if (/accept|request|approve|بعد|درخواست|منظوری/.test(n)) return { value: PHOTO_PRIVACY[1] };
      return { reason: "expected one of the photo privacy options" };
    }

    case "comments":
      return { value: v.slice(0, 1000) };

    case "is_visible": {
      const yn = yesNo(v);
      return yn ? { value: yn === "yes" ? "1" : "" } : { reason: "expected Yes or No" };
    }

    default:
      return { reason: "field not supported" };
  }
}

// ---------- partner preferences (optional section) ----------

function isAnyPref(v: string): boolean {
  const n = norm(v);
  return !n || /^(any|no|no preference|no preferences|none|na|n a|not specified|koi nahi|کوئی نہیں|کوئی ترجیح نہیں|کوئی خاص نہیں)$/.test(n);
}

function prefRangeNumbers(v: string): number[] {
  const s = toLatinDigits(v);
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(k|m|lakh|lac|million|billion)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    let n = parseFloat(m[1].replace(/[^\d.]/g, ""));
    if (!Number.isFinite(n)) continue;
    const suffix = (m[2] ?? "").toLowerCase();
    if (suffix === "k") n *= 1_000;
    else if (suffix === "lakh" || suffix === "lac") n *= 100_000;
    else if (suffix === "m" || suffix === "million") n *= 1_000_000;
    else if (suffix === "billion") n *= 1_000_000_000;
    out.push(Math.round(n));
  }
  return out;
}

function splitPrefRange(v: string): [string, string | null] {
  const s = toLatinDigits(v).trim();
  const parts = s
    .split(/\s*(?:-|–|—|\bto\b|\bse\b|سے)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts[1]];
  return [s, null];
}

type PrefResolved = { pref?: Record<string, unknown>; note?: string; skip?: boolean; reason?: string };

function resolvePrefValue(key: string, v: string): PrefResolved {
  if (key === "pref_notes") {
    if (isAnyPref(v)) return { skip: true };
    return { note: v.slice(0, 300) };
  }
  if (isAnyPref(v)) return { skip: true };

  switch (key) {
    case "pref_age": {
      const nums = prefRangeNumbers(v);
      if (!nums.length) return { reason: "age not recognised (use e.g. 25 - 35)" };
      const valid = nums.filter((n) => n >= 18 && n <= 80);
      if (!valid.length) return { reason: "age must be between 18 and 80" };
      const a = valid[0];
      const b = valid[1] ?? valid[0];
      return { pref: { age_min: Math.min(a, b), age_max: Math.max(a, b) } };
    }
    case "pref_height": {
      const [a, b] = splitPrefRange(v);
      const cmA = parseHeight(a);
      const cmB = b ? parseHeight(b) : cmA;
      if (!cmA && !cmB) return { reason: "height not recognised (use 5'4\" or 163 cm)" };
      const list = [cmA, cmB].filter((n): n is number => n != null);
      return { pref: { height_min_cm: Math.min(...list), height_max_cm: Math.max(...list) } };
    }
    case "pref_caste": {
      const c = exactOption(v, CASTES) ?? exactOption(parseCaste(v), CASTES);
      return c ? { pref: { caste: c } } : { reason: "caste not recognised" };
    }
    case "pref_maslak": {
      const r = resolveValue("sect", v);
      if (r.value && (SECTS as readonly string[]).includes(r.value)) return { pref: { maslak: r.value } };
      return { reason: r.reason ?? "maslak not recognised" };
    }
    case "pref_education": {
      const r = resolveValue("education", v);
      if (r.value && (EDUCATION as readonly string[]).includes(r.value)) return { pref: { education: r.value } };
      return { reason: "education not recognised" };
    }
    case "pref_income": {
      const nums = prefRangeNumbers(v);
      if (!nums.length) return { reason: "income not recognised (use e.g. 50,000 - 200,000)" };
      const a = nums[0];
      const b = nums[1] ?? nums[0];
      return { pref: { income_min: Math.min(a, b), income_max: Math.max(a, b) } };
    }
    case "pref_marital_status": {
      const r = resolveValue("marital_status", v);
      if (r.value && (MARITAL as readonly string[]).includes(r.value)) return { pref: { marital_status: r.value } };
      return { reason: r.reason ?? "expected First Marriage / Second Marriage" };
    }
    case "pref_complexion": {
      const r = resolveValue("complexion", v);
      if (r.value && (COMPLEXIONS as readonly string[]).includes(r.value)) return { pref: { complexion: r.value } };
      return { reason: r.reason ?? "expected Fair / Wheatish / Dusky / Dark" };
    }
    default:
      return { reason: "field not supported" };
  }
}

// ---------- public parse API ----------

export type ParseResult = {
  values: Record<string, string>;
  applied: string[];
  total: number;
  notApplied: { line: string; reason: string }[];
};

export function parseWhatsAppForm(text: string): ParseResult {
  const values: Record<string, string> = {};
  const applied = new Set<string>();
  const notApplied: { line: string; reason: string }[] = [];
  const lineByKey = new Map<string, string>();
  const prefObj: Record<string, unknown> = {};

  let inRequirements = false;
  let inPreferences = false;

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || /^[-=_*]{3,}$/.test(line)) continue;
    // Strip leading list numbering / keycap emojis: "1: Gender: Female", "1️⃣ Gender: Female".
    line = line
      .replace(/^[0-9]+(?:\uFE0F)?(?:\u20E3|\?)\s*/, "")
      .replace(/^\d+\s*[.):\-]\s*/, "")
      .replace(/^[*•\s]+|[*\s]+$/g, "")
      .replace(/^_+|_+$/g, "")
      .trim();
    if (!line) continue;

    // Partner Preferences is the optional section at the end of the WhatsApp
    // form; its Age / Height / Caste lines are the candidate's wishlist and
    // must not overwrite their own details.
    const heading = norm(line);
    if (/^partner\s+preferences?\b/.test(heading) || /^preferences?\b/.test(heading)) {
      inPreferences = true;
      continue;
    }
    // Everything after a Requirements / Partner Requirements heading is the
    // candidate's wishlist, not the candidate's own profile - don't let it
    // overwrite their height, city, caste, etc.
    if (!inPreferences && (/^(?:your\s+)?requirements?\b/.test(heading) || /^partner\s+requirements?\b/.test(heading))) {
      inRequirements = true;
      continue;
    }
    if (line.startsWith("#")) continue;
    if (inRequirements) continue;

    line = line.replace(/^(hight|height)\s*[-–—]\s*/i, "Height: ");

    const m = line.match(/^([^:：=]{2,80})[:：=]\s*(.*)$/);
    if (!m) {
      notApplied.push({ line, reason: "no “Label: value” pair" });
      continue;
    }

    const label = m[1].replace(/^[\s*•]+|[\s*]+$/g, "");
    const field = inPreferences ? matchPrefField(label) : matchField(label);
    if (!field) {
      notApplied.push({ line, reason: inPreferences ? "unrecognised partner preference label" : "unrecognised label" });
      continue;
    }

    const value = cleanValue(m[2]);
    if (!value) continue; // blank line left in the template - nothing to apply
    if (field.hint && (norm(value) === norm(field.hint) || norm(value) === norm(`(${field.hint})`))) {
      notApplied.push({ line, reason: "example placeholder left unchanged" });
      continue;
    }

    if (inPreferences) {
      const prefResolved = resolvePrefValue(field.key, value);
      if (prefResolved.skip) continue;
      if (prefResolved.reason) {
        notApplied.push({ line, reason: prefResolved.reason });
        continue;
      }
      if (prefResolved.pref) Object.assign(prefObj, prefResolved.pref);
      if (prefResolved.note !== undefined) values.requirements_text = prefResolved.note;
      applied.add(field.key);
      lineByKey.set(field.key, line);
      continue;
    }

    const resolved = resolveValue(field.key, value);
    if (resolved.value === undefined) {
      notApplied.push({ line, reason: resolved.reason ?? "value not recognised" });
      continue;
    }

    values[field.key] = resolved.value;
    applied.add(field.key);
    lineByKey.set(field.key, line);
  }

  if (Object.keys(prefObj).length > 0) {
    values.partner_preferences = JSON.stringify(prefObj);
  }

  // Cross-field sanity: keep city/province and Pakistan/overseas consistent
  // with what this form can actually display.
  if (values.home_city && !values.province) {
    const province = PROVINCES.find((p) => (PROVINCE_CITIES[p] ?? []).includes(values.home_city));
    if (province) {
      values.province = province;
      applied.add("province");
    }
  }
  if (values.home_city && values.province && !(PROVINCE_CITIES[values.province] ?? []).includes(values.home_city)) {
    notApplied.push({
      line: lineByKey.get("home_city") ?? `Home City: ${values.home_city}`,
      reason: `city is not in the ${values.province} city list`,
    });
    delete values.home_city;
    applied.delete("home_city");
  }
  if (values.country_scope === "Pakistan") {
    for (const key of ["country", "current_city_abroad"] as const) {
      if (values[key]) {
        notApplied.push({
          line: lineByKey.get(key) ?? `${key}: ${values[key]}`,
          reason: "not applied because Country is Pakistan",
        });
        delete values[key];
        applied.delete(key);
      }
    }
  }

  return {
    values,
    applied: [
      ...WHATSAPP_FIELDS.filter((f) => applied.has(f.key)).map((f) => f.key),
      ...PREF_WHATSAPP_FIELDS.filter((f) => applied.has(f.key)).map((f) => f.key),
    ],
    total: WHATSAPP_FIELDS.length + PREF_WHATSAPP_FIELDS.length,
    notApplied,
  };
}

// ---------- clipboard ----------

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(ta);
  }
}

// ---------- UI ----------

export default function WhatsAppIntakePanel({
  onParsed,
}: {
  onParsed: (values: Record<string, string>) => void;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [showTemplate, setShowTemplate] = useState(false);
  const template = buildWhatsAppTemplate();

  async function handleCopy() {
    const ok = await copyText(template);
    setCopied(ok ? "ok" : "fail");
    if (!ok) setShowTemplate(true);
    window.setTimeout(() => setCopied("idle"), 3000);
  }

  function handleParse() {
    const parsed = parseWhatsAppForm(text);
    setResult(parsed);
    if (Object.keys(parsed.values).length) onParsed(parsed.values);
  }

  const box = "rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm";

  return (
    <section className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">
            WhatsApp text form <span className="font-normal text-neutral-500">/ واٹس ایپ فارم</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            For applicants who cannot use the web form: copy the template, send it on WhatsApp, then paste their reply below and click Auto-Fill Profile.
            Auto-fill only fills this form for review — nothing is submitted or sent.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-10 inline-flex items-center rounded-lg border border-[#440D10]/30 bg-[#440D10]/[0.04] px-4 text-sm font-semibold text-[#440D10] hover:bg-[#440D10]/[0.08]"
        >
          {copied === "ok" ? "Copied ✓" : "Copy WhatsApp template"}
        </button>
      </div>

      {copied === "fail" && (
        <p className="text-xs text-red-600">
          Could not copy automatically. Select the template text below and copy it manually.
        </p>
      )}

      <button
        type="button"
        onClick={() => setShowTemplate((v) => !v)}
        className="text-xs font-medium text-neutral-500 hover:text-neutral-800 underline-offset-2 hover:underline"
      >
        {showTemplate ? "Hide template text" : "Show template text"}
      </button>

      {showTemplate && (
        <textarea
          readOnly
          value={template}
          rows={8}
          aria-label="WhatsApp profile form template"
          className={`${box} w-full font-mono text-[11px] leading-5 text-neutral-700`}
        />
      )}

      <label className="block">
        <span className="text-xs font-medium text-neutral-600">
          Paste the filled reply / بھرا ہوا جواب یہاں چسپاں کریں
        </span>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          rows={6}
          placeholder={"Name / نام: Ali Khan\nGender / جنس: Male\nDate of Birth / تاریخ پیدائش: 1990-05-14"}
          className={`${box} mt-1 w-full font-mono text-xs leading-5`}
        />
      </label>

      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={handleParse}
          disabled={!text.trim()}
          className="min-h-10 inline-flex items-center rounded-lg bg-[#440D10] px-5 text-sm font-semibold text-white hover:bg-[#5a1419] disabled:opacity-50"
        >
          Auto-Fill Profile
        </button>
        <button
          type="button"
          onClick={() => {
            setText("");
            setResult(null);
          }}
          className="text-xs text-neutral-500 hover:text-neutral-800"
        >
          Clear
        </button>
      </div>

      {result && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs space-y-2" aria-live="polite">
          <p className="font-medium text-neutral-800">
            Auto-filled {result.applied.length} of {result.total} fields.{" "}
            {result.applied.length
              ? "Review the form below before submitting."
              : "Nothing was applied — check the labels."}
          </p>
          {result.notApplied.length > 0 && (
            <div>
              <p className="font-semibold text-amber-800">
                Not applied ({result.notApplied.length} line{result.notApplied.length === 1 ? "" : "s"}):
              </p>
              <ul className="mt-1 max-h-40 overflow-auto space-y-1 text-neutral-600">
                {result.notApplied.map((entry, i) => (
                  <li key={i} className="break-words">
                    <span className="font-mono text-[11px] text-neutral-500">{entry.line}</span>
                    {" — "}
                    {entry.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
