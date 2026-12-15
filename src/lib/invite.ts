/** Where the invite page lives. The Android app is set up to open links to this host (see app.json). */
export const INVITE_HOST = 'milklog.refactrix.com';

/** Keeps only the 24 letters and digits of a login code; null when it cannot be one. */
export function cleanInviteCode(value: string | undefined | null): string | null {
  const code = (value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return /^[0-9A-F]{24}$/.test(code) ? code : null;
}

/** The link the milkman sends. Tapping it opens the app and signs the customer in. */
export function inviteLink(code: string): string {
  return `https://${INVITE_HOST}/i/${cleanInviteCode(code) ?? ''}`;
}
