/**
 * Per-IP daily cap for the endpoint tester's proxy route (issue #52): the
 * route must not become an open relay, so each visitor IP gets a small fixed
 * number of proxied submissions per UTC day. In-memory sliding accounting
 * like lib/endpoint.ts — resets on process restart, which is acceptable for
 * abuse basics; the validator, not this limiter, is the real safety wall.
 */
export const TOOL_TEST_DAILY_CAP = 20;
export const DELIVERABILITY_CHECK_DAILY_CAP = 20;

const recentDeliverabilityByClient = new Map<string, number[]>();

/** True when this IP already used its daily DNS-check budget. */
export function deliverabilityLimited(ip: string, now: number = Date.now()): boolean {
  const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
  const recent = (recentDeliverabilityByClient.get(ip) ?? []).filter((time) => time >= dayStart);
  if (recent.length >= DELIVERABILITY_CHECK_DAILY_CAP) {
    recentDeliverabilityByClient.set(ip, recent);
    return true;
  }
  recent.push(now);
  recentDeliverabilityByClient.set(ip, recent);
  return false;
}

const recentByClient = new Map<string, number[]>();

/** True when this IP already used its daily tester budget. */
export function testSubmitLimited(ip: string, now: number = Date.now()): boolean {
  const dayStart = Math.floor(now / 86_400_000) * 86_400_000;
  pruneExpired(dayStart);
  const recent = (recentByClient.get(ip) ?? []).filter((t) => t >= dayStart);
  if (recent.length >= TOOL_TEST_DAILY_CAP) {
    recentByClient.set(ip, recent);
    return true;
  }
  recent.push(now);
  recentByClient.set(ip, recent);
  return false;
}

function pruneExpired(dayStart: number): void {
  if (recentByClient.size < 5_000) return;
  for (const [ip, times] of recentByClient) {
    const fresh = times.filter((t) => t >= dayStart);
    if (fresh.length === 0) recentByClient.delete(ip);
    else recentByClient.set(ip, fresh);
  }
}

/** Extracts the client IP from proxy headers, mirroring hosting reality. */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("cf-connecting-ip") ?? "unknown";
}
