// Directory filter configuration
// To enable a new filter: set enabled: true and it will appear in the UI
//
// Photo-exempt professions (see PHOTO_EXEMPT_PROFESSIONS / is_photo_exempt_profession):
// there is no member-facing "with photo" filter today. If one is added, exempt complete
// members must stay findable for matching — do not require a visible photo for them.

import { MARITAL, EDUCATION, PROFESSIONS, SECTS } from "./options";

export type FilterType = "select" | "text" | "number" | "number-range";

export type FilterConfig = {
  key: string;
  label: string;
  type: FilterType;
  enabled: boolean;
  // For select filters: the option list
  options?: readonly string[];
  // For number-range: the two input field configs
  rangeFields?: {
    min: { key: string; label: string; placeholder?: string };
    max: { key: string; label: string; placeholder?: string };
  };
  // For text filters
  placeholder?: string;
  // Column name in profiles table (for backend filtering)
  column?: string;
  // Custom query param key (defaults to `key`)
  queryParam?: string;
  // Grid column span on small screens
  colSpanSm?: number;
};

export const DIRECTORY_FILTERS: FilterConfig[] = [
  {
    key: "city",
    label: "City",
    type: "text",
    enabled: true,
    placeholder: "Any city",
    column: "city",
  },
  {
    key: "gender",
    label: "Gender",
    type: "select",
    enabled: true,
    // Options rendered dynamically based on user's own gender
    column: "gender",
  },
  {
    key: "age",
    label: "Age",
    type: "number-range",
    enabled: true,
    rangeFields: {
      min: { key: "age_min", label: "Age from" },
      max: { key: "age_max", label: "Age to" },
    },
    column: "date_of_birth", // age is derived from date_of_birth
  },
  {
    key: "marital_status",
    label: "Marital Status",
    type: "select",
    enabled: true,
    options: MARITAL,
    column: "marital_status",
  },
  {
    key: "education",
    label: "Education",
    type: "select",
    enabled: false, // Hidden until enabled
    options: EDUCATION,
    column: "education",
  },
  {
    key: "profession",
    label: "Profession",
    type: "select",
    enabled: false, // Hidden until enabled
    options: PROFESSIONS,
    column: "profession",
  },
  {
    key: "sect",
    label: "Sect",
    type: "select",
    enabled: false, // Hidden until enabled
    options: SECTS,
    column: "sect",
  },
];

// Get only enabled filters
export function getEnabledFilters(): FilterConfig[] {
  return DIRECTORY_FILTERS.filter((f) => f.enabled);
}

// Get filter by key
export function getFilter(key: string): FilterConfig | undefined {
  return DIRECTORY_FILTERS.find((f) => f.key === key);
}
