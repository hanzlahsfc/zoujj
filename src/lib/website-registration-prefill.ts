import {
  CHILDREN_DETAILS,
  COUNTRY_SCOPES,
  displayMarital,
  HOUSES,
  MARITAL,
  RELATIONSHIPS,
  RELIGIONS,
} from "@/lib/options";

// Maps a website popup submission (public.website_registrations.details, keyed by
// profile column) onto the admin "Create Full Profile" form field names. Pure
// mapping only: nothing is saved or sent. Staff still reviews every field and
// picks the package tier before the profile is created.

type Details = Record<string, string | number> | null;

const MAX_LENGTHS: Record<string, number> = {
  full_name: 80,
  gender: 10,
  date_of_birth: 10,
  relationship: 80,
  marital_status: 120,
  children_details: 120,
  children_count: 3,
  complexion: 40,
  height_cm: 4,
  religion: 40,
  sect: 40,
  caste: 80,
  education: 80,
  profession: 80,
  monthly_income: 80,
  province: 60,
  home_city: 60,
  city: 60,
  area: 60,
  house: 20,
  house_size: 80,
  father_occupation: 60,
  mother_occupation: 60,
  father_birth_city: 60,
  mother_birth_city: 60,
  brothers: 3,
  sisters: 3,
  brothers_married: 3,
  sisters_married: 3,
  disability: 10,
  disability_details: 200,
  comments: 1000,
  photo_privacy: 80,
  mobile: 20,
};

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

// Values arrive from the WordPress form as its own option labels. Keep the
// selected option when it matches one of ours; otherwise leave the raw text
// for staff to fix (SelectOther will show it as custom text).
function pickOption(value: string, options: readonly string[]): string {
  if (!value) return "";
  const exact = options.find((option) => option === value);
  if (exact) return exact;
  const lower = value.toLowerCase();
  const caseInsensitive = options.find((option) => option.toLowerCase() === lower);
  if (caseInsensitive) return caseInsensitive;
  const prefixed = options.find((option) => option.toLowerCase().startsWith(`${lower} (`));
  return prefixed ?? value;
}

export function websiteRegistrationPrefill(details: Details): Record<string, string> {
  if (!details) return {};
  const values: Record<string, string> = {};

  for (const [key, max] of Object.entries(MAX_LENGTHS)) {
    const value = text(details[key]).slice(0, max);
    if (value) values[key] = value;
  }

  if (values.gender !== "male" && values.gender !== "female") delete values.gender;
  if (values.date_of_birth && !/^\d{4}-\d{2}-\d{2}$/.test(values.date_of_birth)) {
    delete values.date_of_birth;
  }

  for (const [key, options] of [
    ["relationship", RELATIONSHIPS],
    ["marital_status", MARITAL],
    ["children_details", CHILDREN_DETAILS],
    ["religion", RELIGIONS],
    ["house", HOUSES],
  ] as const) {
    if (values[key]) values[key] = pickOption(values[key], options);
  }
  if (values.marital_status) values.marital_status = displayMarital(values.marital_status);

  // The public form stores the actual country ("Pakistan" or an overseas
  // country); the admin form splits that into country scope + country name.
  const country = text(details.country).slice(0, 80);
  if (country === "Pakistan") {
    values.country_scope = COUNTRY_SCOPES[0];
  } else if (country) {
    values.country_scope = COUNTRY_SCOPES[1];
    values.country = country;
  }

  // The submission email becomes the admin-only contact email. It is never
  // emailed automatically by the create flow.
  const email = text(details.email).slice(0, 254);
  if (email) values.contact_email = email;

  return values;
}
