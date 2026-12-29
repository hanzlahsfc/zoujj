/**
 * Validates that a redirect path is safe to use.
 * Prevents open redirect vulnerabilities by ensuring the path:
 * - Starts with a single forward slash
 * - Does not start with // (protocol-relative URL)
 * - Does not start with /\ (backslash variant)
 * 
 * @param path - The path to validate
 * @param fallback - The fallback path if validation fails (default: "/lounge")
 * @returns A safe path to redirect to
 */
export function safeRedirectPath(path: string | null | undefined, fallback = "/lounge"): string {
  if (!path || typeof path !== "string") return fallback;
  const trimmed = path.trim();
  // Must start with / but not // or /\
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}
