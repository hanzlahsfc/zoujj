"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";

const OTHER_RE = /^other(?:\s*\(specify\))?s?$/i;

// Dropdown where the "Other" / "Other (Specify)" option reveals a free-text
// input. Submits a single value under `name`: the chosen option, or the
// trimmed custom text while the trigger is selected. `${name}_other` mirrors
// the trigger state so callers can tell "Other selected but empty" apart from
// "nothing selected".
//
// With `searchable`, the select becomes a type-to-filter combobox instead of
// a native select, which makes long lists (e.g. Caste) much easier to scan.
export default function SelectOther({
  name, label, options, defaultValue, required, placeholder,
  otherLabel, otherPlaceholder, otherRequired, searchable = false, onValueChange,
}: {
  name: string; label: string; options: readonly string[];
  defaultValue?: string | null; required?: boolean; placeholder?: string;
  // Extra controls for the revealed free-text input.
  otherLabel?: string; otherPlaceholder?: string; otherRequired?: boolean;
  searchable?: boolean;
  // Called whenever the selection / custom text changes (for draft autosave).
  onValueChange?: (value: string) => void;
}) {
  const otherOption = options.find((o) => OTHER_RE.test(o)) ?? null;
  const trigger = otherOption ?? "";
  const known = defaultValue ? options.includes(defaultValue) : true;
  const [choice, setChoice] = useState<string>(defaultValue ? (known ? defaultValue : trigger) : "");
  const [custom, setCustom] = useState<string>(known ? "" : defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const inputId = useId();
  const isOther = !!otherOption && choice === trigger;

  const visibleOptions = useMemo(() => {
    if (!searchable) return options;
    const q = query.trim().toLowerCase();
    const rest = otherOption ? options.filter((o) => o !== otherOption) : options;
    const matches = q ? rest.filter((o) => o.toLowerCase().includes(q)) : rest;
    return otherOption ? [...matches, otherOption] : matches;
  }, [options, query, searchable, otherOption]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [open]);

  const selectOption = (o: string) => {
    setChoice(o);
    setOpen(false);
    setQuery("");
    setHighlight(0);
    onValueChange?.(o === trigger && otherOption ? "" : o);
  };

  const hidden = (
    <>
      <input type="hidden" name={name} value={isOther ? custom.trim() : choice} />
      <input type="hidden" name={`${name}_other`} value={isOther ? "1" : ""} />
    </>
  );

  const customInput = isOther && (
    <label className="min-[360px]:col-span-2 block">
      {otherLabel && <span className="text-[13px] font-medium text-neutral-600">{otherLabel}</span>}
      <input
        value={custom}
        onChange={(e) => {
          setCustom(e.target.value);
          onValueChange?.(e.target.value);
        }}
        required={required || otherRequired}
        autoFocus={searchable}
        maxLength={80}
        placeholder={otherPlaceholder ?? "Please specify / وضاحت کریں"}
        className={`${otherLabel ? "mt-1.5" : ""} w-full min-h-11 border border-neutral-200 rounded-xl px-4 py-3 text-base bg-white outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15`}
      />
    </label>
  );

  if (searchable) {
    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
        setHighlight((h) => Math.min(h + 1, visibleOptions.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        if (open && visibleOptions[highlight]) {
          e.preventDefault();
          selectOption(visibleOptions[highlight]);
        }
      } else if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    };

    return (
      <>
        <div ref={wrapRef} className="relative">
          <label htmlFor={inputId} className="block">
            <span className="text-[13px] font-medium text-neutral-600">{label}{required && " *"}</span>
            <span className="relative mt-1.5 block">
              <input
                id={inputId}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                autoComplete="off"
                value={open ? query : choice}
                placeholder={choice || placeholder || "Search or select…"}
                onFocus={() => { setOpen(true); setQuery(""); setHighlight(0); }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                  setHighlight(0);
                  if (choice) setChoice("");
                }}
                onKeyDown={onKeyDown}
                className="w-full min-h-11 border border-neutral-200 rounded-xl px-4 py-3 pe-10 text-base bg-white outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 transition-transform ${open ? "rotate-180" : ""}`}
              >
                <path d="M5 7.5l5 5 5-5" />
              </svg>
            </span>
          </label>
          {open && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-auto rounded-xl border border-neutral-200 bg-white py-1 shadow-lg"
            >
              {visibleOptions.map((o, idx) => (
                <li key={o} role="option" aria-selected={choice === o}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlight(idx)}
                    onClick={() => selectOption(o)}
                    className={`block w-full px-4 py-2.5 text-left text-sm ${idx === highlight ? "bg-brand/10 text-brand" : "text-neutral-700"} ${o === trigger ? "border-t border-neutral-100 font-medium" : ""}`}
                  >
                    {o}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hidden}
        </div>
        {customInput}
      </>
    );
  }

  // Fragment root: when used inside a 2-col grid row, the "Other" free-text
  // input becomes its own grid item and spans the full row below the pair
  // (col-span is a no-op in plain block containers).
  return (
    <>
      <label className="block">
        <span className="text-[13px] font-medium text-neutral-600">{label}{required && " *"}</span>
        <select
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            onValueChange?.(e.target.value);
          }}
          required={required}
          className="mt-1.5 w-full min-h-11 border border-neutral-200 rounded-xl px-4 py-3 text-base bg-white outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
        >
          <option value="">{placeholder ?? "Select…"}</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        {hidden}
      </label>
      {customInput}
    </>
  );
}
