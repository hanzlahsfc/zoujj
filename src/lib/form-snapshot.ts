"use client";

/**
 * React 19 resets an action form the moment it is submitted. When the server
 * action comes back with an error, every uncontrolled field would be empty and
 * the error would point at blanks. These helpers snapshot the values on submit
 * and put them back after a failed submit so the admin never loses a filled
 * profile form.
 */

export type FormSnapshot = Array<[string, string]>;

export function snapshotForm(form: HTMLFormElement): FormSnapshot {
  const out: FormSnapshot = [];
  const data = new FormData(form);
  data.forEach((value, key) => {
    if (typeof value === "string") out.push([key, value]);
  });
  return out;
}

export function restoreForm(form: HTMLFormElement, snapshot: FormSnapshot): void {
  const seen = new Set<string>();
  for (const [key, value] of snapshot) {
    if (seen.has(key)) continue;
    seen.add(key);
    const nodes = form.querySelectorAll(`[name="${key.replace(/["\\]/g, "\\$&")}"]`);
    nodes.forEach((node) => {
      if (node instanceof HTMLInputElement) {
        if (node.type === "file") return;
        if (node.type === "checkbox" || node.type === "radio") {
          node.checked = node.value === value || (node.type === "checkbox" && value === "on");
        } else {
          node.value = value;
        }
      } else if (node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) {
        node.value = value;
      }
    });
  }
}
