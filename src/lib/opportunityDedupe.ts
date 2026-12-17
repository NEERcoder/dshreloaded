type OpportunityIdentity = {
  id: string;
};

export function uniqueOpportunities<T extends OpportunityIdentity>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function excludeOpportunityIds<T extends OpportunityIdentity>(items: T[], ids: Iterable<string>): T[] {
  const excluded = new Set(ids);
  return items.filter((item) => !excluded.has(item.id));
}
