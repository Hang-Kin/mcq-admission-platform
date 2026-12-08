/**
 * Pages Transfer mode does not use. The files stay. The nav hides them,
 * and transferGate shows a short message if someone types the address.
 */

const TRANSFER_HIDDEN_PREFIXES = [
  "/admin/advanced",
  "/admin/bank",
  "/admin/exams",
  "/admin/questions",
  "/admin/review",
  "/admin/schedule",
  "/admin/settings",
];

function cleanPath(pathname: string): string {
  const clean = (pathname.split("#")[0] ?? "").split("?")[0] ?? "";
  return clean.length > 1 && clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

export function isTransferHiddenRoute(pathname: string): boolean {
  const path = cleanPath(pathname);
  return TRANSFER_HIDDEN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
