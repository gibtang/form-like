/** Browser storage for guest-published form claim keys (issue #49).
 * Imported only from client components; storage failures are non-fatal. */

export interface GuestClaim {
  formId: string;
  token: string;
}

const GUEST_CLAIMS_KEY = "formlike.guestClaims";

function isClaim(value: unknown): value is GuestClaim {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as GuestClaim).formId === "string" &&
    typeof (value as GuestClaim).token === "string"
  );
}

export function loadGuestClaims(): GuestClaim[] {
  try {
    const raw = localStorage.getItem(GUEST_CLAIMS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isClaim) : [];
  } catch {
    return [];
  }
}

export function appendGuestClaim(claim: GuestClaim): void {
  try {
    const next = loadGuestClaims().filter((c) => c.formId !== claim.formId);
    next.push(claim);
    localStorage.setItem(GUEST_CLAIMS_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode): the claim lives in this tab only.
  }
}

export function removeGuestClaims(formIds: string[]): void {
  try {
    const drop = new Set(formIds);
    localStorage.setItem(GUEST_CLAIMS_KEY, JSON.stringify(loadGuestClaims().filter((c) => !drop.has(c.formId))));
  } catch {
    // Ignore; stale claims only cause a harmless re-attempt later.
  }
}
