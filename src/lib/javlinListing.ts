/**
 * Pure helpers shared by the JAVLIN listing cards. No imports so the unit
 * tests can load this file directly with Node's type stripping.
 */

export const ORG_TINTS = [
  "#8B1A2B",
  "#111111",
  "#B5470B",
  "#5B34C4",
  "#1B5FA8",
  "#7A2E6B",
  "#0B6B42",
] as const;

/** Stable per-organisation tint; the same name always gets the same colour. */
export function orgTint(name: string): string {
  const text = (name ?? "").trim().toLowerCase();
  if (!text) return ORG_TINTS[0];
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return ORG_TINTS[hash % ORG_TINTS.length];
}

/**
 * Short text mark for an organisation: its first word when that word is short
 * ("MARS", "IIT"), otherwise the first letter. Never longer than four letters.
 */
export function orgMonogram(name: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "•";
  const first = words[0].replace(/[^A-Za-z0-9]/g, "");
  if (!first) return "•";
  return (first.length <= 4 ? first : first.slice(0, 1)).toUpperCase();
}

/** An explicit "Not stated" fallback for optional facts. */
export function statedOr(value: string | null | undefined): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text || "Not stated";
}

export type ListingCountInput = {
  loading: boolean;
  filtered: boolean;
  visibleCount: number;
  openTotal: number;
  countNoun: { one: string; many: string };
};

/** Result counter shown above the listing grid. */
export function formatListingCount({
  loading,
  filtered,
  visibleCount,
  openTotal,
  countNoun,
}: ListingCountInput): string {
  if (loading) return "Loading listings…";
  if (filtered) return `${visibleCount} of ${openTotal} shown`;
  return `${openTotal} ${openTotal === 1 ? countNoun.one : countNoun.many}`;
}
