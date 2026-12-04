/**
 * URL fields that land in JSON-LD / <img src> / sameAs must be http(s).
 * Reject javascript:, data:, and other schemes that enable stored XSS.
 * Empty string is allowed (callers map it to NULL).
 */
export function isSafeHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Returns trimmed value or "" if empty; throws if non-empty and unsafe. */
export function assertSafeHttpUrl(
  value: string,
  fieldName: string
): string {
  const trimmed = value.trim();
  if (!isSafeHttpUrl(trimmed)) {
    throw new Error(`Invalid URL for ${fieldName}`);
  }
  return trimmed;
}
