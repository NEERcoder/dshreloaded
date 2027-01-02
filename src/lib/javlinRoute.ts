/**
 * Clean aliases for the five redesigned section routes, plus the set that uses
 * the JAVLIN section shell. Aliases resolve to the existing canonical paths so
 * every old link keeps working and the canonical URL never changes.
 */
export const SECTION_ALIASES: Record<string, string> = {
  "/internships": "/opportunities/internships",
  "/certifications": "/opportunities/certifications",
  "/competitions": "/opportunities/competitions",
  "/research": "/opportunities/research",
};

export const JAVLIN_PAGE_PATHS = [
  "/opportunities/internships",
  "/opportunities/certifications",
  "/opportunities/competitions",
  "/opportunities/research",
  "/circle",
] as const;

const JAVLIN_PAGE_SET = new Set<string>(JAVLIN_PAGE_PATHS);

export function canonicalizePath(path: string): string {
  if (!path) return path;
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return SECTION_ALIASES[trimmed] ?? (trimmed || '/');
}

export function isJavlinPage(path: string): boolean {
  return JAVLIN_PAGE_SET.has(path);
}
