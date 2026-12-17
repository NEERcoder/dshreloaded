export function formatCompensation(value: unknown): string {
  if (value === null || value === undefined) return "Not disclosed";

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return "Not disclosed";
    if (value === 0) return "Unpaid";
    return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;
  }

  if (typeof value !== "string") return "Not disclosed";
  const text = value.trim();
  if (!text) return "Not disclosed";

  if (/^(unpaid|nil|zero|voluntary|not paid)$/i.test(text)) return "Unpaid";
  if (/^competitive$/i.test(text)) return "Competitive";
  if (/^free$/i.test(text)) return "Unpaid";

  if (/^[+-]?\d+(?:\.\d+)?$/.test(text)) {
    const amount = Number(text);
    if (!Number.isFinite(amount) || amount < 0) return "Not disclosed";
    if (amount === 0) return "Unpaid";
    return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount)}`;
  }

  return text;
}
