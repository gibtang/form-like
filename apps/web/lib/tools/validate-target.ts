/**
 * SSRF guard for the free endpoint tester (issue #52). The tester proxies
 * arbitrary POST targets server-side, so every destination must be a public
 * http(s) URL before any request leaves. Two layers:
 *
 * 1. validateTargetUrl — pure textual checks on the URL itself (scheme,
 *    userinfo, IP-literal hosts, localhost names). No I/O.
 * 2. assertPublicHost — resolves every DNS address for a hostname and
 *    rejects when any of them is private/loopback/link-local. This is what
 *    stops a public-looking hostname from resolving into an internal range
 *    (including DNS-rebinding first-resolve tricks and single-label internal
 *    names). Redirect hops are re-checked with the same functions by the
 *    proxy (redirect: "manual"), so a public URL cannot bounce us inward.
 */

const ALLOWED_SCHEMES: Record<string, true> = { "http:": true, "https:": true };

/** True when the string parses as an IPv4 dotted quad. */
function isIPv4(host: string): boolean {
  return /^(\d{1,3})(\.\d{1,3}){3}$/.test(host);
}

/**
 * Public-IP decision for one literal address. Covers RFC1918 private space,
 * loopback, link-local (including the 169.254.169.254 cloud-metadata
 * endpoint), the unspecified and CGNAT ranges, multicast/reserved, and the
 * IPv6 loopback/ULA/link-local/site-local ranges plus IPv4-mapped forms.
 */
export function isPublicIp(ip: string): boolean {
  const host = ip.replace(/^\[(.*)\]$/, "$1"); // strip IPv6 brackets
  if (host.includes(":")) {
    const lower = host.toLowerCase();
    // ::ffff:a.b.c.d (or its hex form ::ffff:a00:1) maps back to the IPv4
    // decision space — URLs arrive with the hex form after WHATWG
    // normalization.
    const dotted = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (dotted?.[1]) return isPublicIp(dotted[1]);
    const hex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex?.[1] && hex?.[2]) {
      const hi = parseInt(hex[1], 16);
      const lo = parseInt(hex[2], 16);
      return isPublicIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (lower === "::" || lower === "::1") return false;
    const compressed = lower.replace(/^0+(?=[0-9a-f]{1,4})/g, "");
    if (/^f[c-d]/.test(compressed)) return false; // fc00::/7 ULA
    if (/^fe[89ab]/.test(compressed)) return false; // fe80::/10 link-local
    if (/^fe[cdf]/.test(compressed)) return false; // fec0::/10 site-local
    if (/^ff/.test(compressed)) return false; // multicast
    if (/^2001:db8:/.test(compressed)) return false; // documentation range
    return true;
  }
  if (!isIPv4(host)) return false;
  const octets = host.split(".").map((o) => Number(o));
  const a = octets[0] ?? 0;
  const b = octets[1] ?? 0;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 169 && b === 254) return false; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false; // RFC1918
  if (a === 192 && b === 168) return false; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a >= 224) return false; // multicast + reserved broadcast space
  return true;
}

export type TargetCheck = { ok: true; url: URL } | { ok: false; reason: string };

/**
 * Pure textual validation: scheme, userinfo, hostname sanity, and IP-literal
 * hosts decided without DNS. Returns the parsed URL on success so callers
 * share one parse.
 */
export function validateTargetUrl(raw: string): TargetCheck {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "Enter an endpoint URL." };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, reason: "That is not a valid URL." };
  }
  if (!ALLOWED_SCHEMES[url.protocol]) {
    return { ok: false, reason: "Only http and https endpoints can be tested." };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed." };
  }
  const host = url.hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1");
  if (!host) return { ok: false, reason: "The URL has no hostname." };
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "Internal hostnames cannot be tested." };
  }
  if (isIPv4(host) || host.includes(":")) {
    if (!isPublicIp(host)) {
      return { ok: false, reason: "Private, loopback, and link-local addresses cannot be tested." };
    }
  }
  return { ok: true, url };
}

export interface LookupAddress {
  address: string;
  family: number;
}

/** Default resolver shape so tests can inject a fake DNS result. */
export type HostResolver = (hostname: string) => Promise<LookupAddress[]>;

/** True when every resolved address for a host is publicly routable. */
export function allAddressesPublic(addresses: LookupAddress[]): boolean {
  return addresses.length > 0 && addresses.every((a) => isPublicIp(a.address));
}

/**
 * DNS layer of the guard: resolve and reject unless every address is public.
 * A hostname that resolves to any private/loopback/link-local address fails
 * regardless of what the URL looked like (rebind-style targets included).
 */
export async function assertPublicHost(
  hostname: string,
  resolve: HostResolver,
): Promise<TargetCheck> {
  let addresses: LookupAddress[];
  try {
    addresses = await resolve(hostname);
  } catch {
    return { ok: false, reason: `Could not resolve ${hostname}. Check the hostname and try again.` };
  }
  if (!allAddressesPublic(addresses)) {
    return { ok: false, reason: "This hostname resolves to a private or reserved address and cannot be tested." };
  }
  return { ok: true, url: new URL(`https://${hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1")}`) };
}
