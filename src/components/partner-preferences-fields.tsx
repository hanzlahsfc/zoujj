"use client";
import { CASTES, COMPLEXIONS, EDUCATION, HEIGHTS, MARITAL, SECTS } from "@/lib/options";
import { ANY_PREFERENCE_LABEL, parseStoredPartnerPreferences, type PartnerPreferences } from "@/lib/partner-preferences";

const inputCls =
  "mt-1 w-full min-h-11 border border-neutral-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none transition focus:border-[#440D10] focus:ring-2 focus:ring-[#440D10]/15";
const lblCls = "text-[12.5px] font-medium text-neutral-600";

function AnySelect({
  name, label, options, value,
}: {
  name: string; label: string; options: readonly string[]; value: string | null;
}) {
  return (
    <label className="block">
      <span className={lblCls}>{label}</span>
      <select name={name} defaultValue={value ?? ""} className={inputCls}>
        <option value="">{ANY_PREFERENCE_LABEL}</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

/**
 * Structured Partner Preferences fields (shared by the admin Create Full
 * Profile form and the member/admin profile edit wizard). Empty values mean
 * "Any / No preference". The server stores these in profiles.partner_preferences.
 */
export default function PartnerPreferencesFields({ defaults }: { defaults?: unknown }) {
  const p: PartnerPreferences = parseStoredPartnerPreferences(defaults);
  const heightOptions = HEIGHTS.map((h) => ({ cm: String(h.cm), label: h.label }));

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <span className={lblCls}>Age (From - To)</span>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <input
              name="pref_age_min"
              type="number"
              min={18}
              max={80}
              inputMode="numeric"
              placeholder="Any"
              aria-label="Minimum age"
              defaultValue={p.age_min ?? ""}
              className={inputCls.replace("mt-1 ", "")}
            />
            <input
              name="pref_age_max"
              type="number"
              min={18}
              max={80}
              inputMode="numeric"
              placeholder="Any"
              aria-label="Maximum age"
              defaultValue={p.age_max ?? ""}
              className={inputCls.replace("mt-1 ", "")}
            />
          </div>
        </div>

        <div>
          <span className={lblCls}>Height (From - To)</span>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <select name="pref_height_min" aria-label="Minimum height" defaultValue={p.height_min_cm != null ? String(p.height_min_cm) : ""} className={inputCls.replace("mt-1 ", "")}>
              <option value="">{ANY_PREFERENCE_LABEL}</option>
              {heightOptions.map((h) => (
                <option key={h.cm} value={h.cm}>{h.label}</option>
              ))}
            </select>
            <select name="pref_height_max" aria-label="Maximum height" defaultValue={p.height_max_cm != null ? String(p.height_max_cm) : ""} className={inputCls.replace("mt-1 ", "")}>
              <option value="">{ANY_PREFERENCE_LABEL}</option>
              {heightOptions.map((h) => (
                <option key={h.cm} value={h.cm}>{h.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <AnySelect name="pref_caste" label="Caste" options={CASTES} value={p.caste} />
        <AnySelect name="pref_maslak" label="Maslak" options={SECTS} value={p.maslak} />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <AnySelect name="pref_education" label="Education" options={EDUCATION} value={p.education} />
        <AnySelect name="pref_marital_status" label="Marital Status" options={MARITAL} value={p.marital_status} />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <span className={lblCls}>Monthly Income in PKR (From - To)</span>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <input
              name="pref_income_min"
              type="number"
              min={0}
              step={5000}
              inputMode="numeric"
              placeholder="Any"
              aria-label="Minimum monthly income"
              defaultValue={p.income_min ?? ""}
              className={inputCls.replace("mt-1 ", "")}
            />
            <input
              name="pref_income_max"
              type="number"
              min={0}
              step={5000}
              inputMode="numeric"
              placeholder="Any"
              aria-label="Maximum monthly income"
              defaultValue={p.income_max ?? ""}
              className={inputCls.replace("mt-1 ", "")}
            />
          </div>
        </div>
        <AnySelect name="pref_complexion" label="Complexion" options={COMPLEXIONS} value={p.complexion} />
      </div>

      <p className="text-[11.5px] leading-relaxed text-neutral-400">
        Leave any field on “{ANY_PREFERENCE_LABEL}” or blank if there is no preference.
      </p>
    </div>
  );
}
