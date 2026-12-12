/** Display-side versions of rules the database enforces, plus error mapping. No server dependencies. */

export type InviteState = "valid" | "revoked" | "expired" | "used";
interface InviteFacts {
  revoked: boolean;
  expires_at: string | null;
  max_uses: number | null;
  use_count: number;
}
export function inviteState(i: InviteFacts, now = new Date()): InviteState {
  if (i.revoked) return "revoked";
  if (i.expires_at && new Date(i.expires_at) < now) return "expired";
  if (i.max_uses !== null && i.use_count >= i.max_uses) return "used";
  return "valid";
}

/** birth: YYYY-MM-DD */
export function isMinor(birth: string, now = new Date()): boolean {
  const [y, m, d] = birth.split("-").map(Number);
  const eighteenth = new Date(y + 18, m - 1, d);
  return eighteenth > now;
}

/** Codes raised by the database, each with a message under "errors" in messages/*.json. */
const DB_ERRORS = [
  "invite_required", "invite_invalid", "invite_expired", "invite_used", "terms_required", "birth_date_required", "parent_email_required",
  "parent_name_required", "signature_required", "consent_not_found", "consent_revoked", "consent_expired", "wait_before_resend",
  "reason_required", "cannot_change_self", "forbidden",
] as const;
export function errorCode(message?: string | null): string {
  return DB_ERRORS.find((code) => message?.includes(code)) ?? "generic";
}

/** Only paths inside this site, never another address. */
export function safePath(path: string | null): string {
  return path && /^\/(?![/\\])[\w\-/]*$/.test(path) ? path : "/go";
}
