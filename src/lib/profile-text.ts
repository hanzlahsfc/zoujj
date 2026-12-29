/**
 * "About You & Partner Requirements" is stored in one `comments` column so
 * existing profiles keep working. The profile editor edits them as two
 * separate fields and the PDF template splits them again for its cards.
 */
const REQUIREMENTS_RE =
  /(?:^|\r?\n)[ \t]*(?:(?:partner|life\s+partner)\s+)?(?:requirements?|preferences?)[ \t]*[:\-–—]?[ \t]*/i;

export function splitProfileComments(raw?: string | null): {
  about: string;
  requirements: string;
} {
  const text = (raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return { about: "", requirements: "" };
  const match = text.match(REQUIREMENTS_RE);
  if (!match || match.index === undefined) return { about: text, requirements: "" };
  return {
    about: text.slice(0, match.index).trim(),
    requirements: text.slice(match.index + match[0].length).trim(),
  };
}

export function combineProfileComments(aboutRaw?: string | null, requirementsRaw?: string | null): string {
  const about = splitProfileComments(aboutRaw).about;
  const requirements = (requirementsRaw ?? "").trim();
  if (!requirements) return about;
  return about ? `${about}\n\nRequirements:\n${requirements}` : `Requirements:\n${requirements}`;
}
