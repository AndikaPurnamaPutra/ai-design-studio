/**
 * Name of the shared Components frame for a design or page container: the design name without the
 * page-container suffix or a numbered section suffix ("ATELIER v5 — 01 Hero — page" → "ATELIER v5 — Components").
 */
export function libraryName(name: string): string {
  const base = name.replace(/ — page$/, '').replace(/ — \d{1,2}\b.*$/, '').trim();
  return `${base || name} — Components`;
}
