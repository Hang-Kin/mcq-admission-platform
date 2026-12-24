/** 參考編號: two letters and six digits, stored uppercase. Example: KE192949. */
export const REFERENCE_NO_RE = /^[A-Z]{2}[0-9]{6}$/;

const REFERENCE_AT_END_RE = /[A-Za-z]{2}[0-9]{6}$/;

/**
 * Pull the 參考編號 out of a scanner string.
 * USB scanners type the letter URL, then often send Enter.
 * Query, hash, and a trailing slash are stripped first.
 * The code must sit at the end of what remains. A bare code is accepted.
 */
export function extractReferenceNo(raw: string): string | null {
  if (typeof raw !== "string") return null;
  let value = raw.trim();
  if (value === "") return null;

  const hash = value.indexOf("#");
  if (hash >= 0) value = value.slice(0, hash);
  const query = value.indexOf("?");
  if (query >= 0) value = value.slice(0, query);
  value = value.replace(/\/+$/, "").trim();
  if (value === "") return null;

  const match = REFERENCE_AT_END_RE.exec(value);
  if (!match) return null;
  const code = match[0].toUpperCase();
  return REFERENCE_NO_RE.test(code) ? code : null;
}

export function normalizeReferenceNo(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return REFERENCE_NO_RE.test(code) ? code : null;
}
