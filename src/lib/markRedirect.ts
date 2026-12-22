/**
 * Where an old MARK link goes now that MARK lives inside the profile.
 *
 * Signed-in students land on their own CIRCLE profile (the record workspace's
 * new home); signed-out visitors go to sign-in, matching the old page's gate.
 * Pure so the mapping can be tested without a router.
 */
export function markRedirectPath(userId: string | null | undefined, _from?: string): string {
  return userId ? `/circle/${userId}` : "/login";
}
