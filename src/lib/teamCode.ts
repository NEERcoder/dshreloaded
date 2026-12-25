// The invite RPC compares the original value. Keep previously shared codes valid.
export const displayTeamCode = (value: string) =>
  value.replace(/^DSH-(?=[A-Z2-9]{5}$)/i, "JAVLIN-");

export const teamCodeForLookup = (value: string) =>
  value.trim().toUpperCase().replace(/^JAVLIN-(?=[A-Z2-9]{5}$)/, "DSH-");
