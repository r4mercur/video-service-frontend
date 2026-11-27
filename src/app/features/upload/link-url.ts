import { MAX_LINK_LENGTH } from './import-api';

/**
 * Client-side check of a pasted link — UX only, so the admin gets a message before a round
 * trip. The backend's ImportUrlGuard and egress proxy are the real checks (internal
 * addresses, ports, what the page redirects to); none of that is repeated here.
 */
export function isImportableLink(raw: string): boolean {
  const value = raw.trim();
  if (!value || value.length > MAX_LINK_LENGTH) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0;
}
