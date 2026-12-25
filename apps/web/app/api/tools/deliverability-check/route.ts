import { resolveTxt, lookup } from "node:dns/promises";
import { NextRequest, NextResponse } from "next/server";
import { assertPublicHost } from "@/lib/tools/validate-target";
import { checkDeliverability } from "@/lib/tools/deliverability";
import type { DeliverabilityInput } from "@/lib/tools/deliverability";
import { clientIpFromHeaders, deliverabilityLimited } from "@/lib/tools/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 10 * 60_000;
const resultCache = new Map<string, { expiresAt: number; result: DeliverabilityInput }>();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { domain?: unknown } | null;
  const domain = typeof body?.domain === "string" ? body.domain.trim().toLowerCase().replace(/\.$/, "") : "";
  if (!domain || domain.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    return NextResponse.json({ ok: false, message: "Enter a valid public domain name." }, { status: 400 });
  }
  if (deliverabilityLimited(clientIpFromHeaders(req.headers))) {
    return NextResponse.json({ ok: false, message: "Daily DNS check limit reached. Try again tomorrow." }, { status: 429 });
  }
  const hostCheck = await assertPublicHost(domain, (host) => lookup(host, { all: true, verbatim: true }));
  if (!hostCheck.ok) return NextResponse.json({ ok: false, message: "Only public domains can be checked." }, { status: 400 });

  const cached = resultCache.get(domain);
  if (cached && cached.expiresAt > Date.now()) return NextResponse.json({ ok: true, result: cached.result });
  try {
    const result = await checkDeliverability(domain, async (name) => {
      try {
        return await resolveTxt(name);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENODATA" || code === "ENOTFOUND") return [];
        throw error;
      }
    });
    resultCache.set(domain, { expiresAt: Date.now() + CACHE_TTL_MS, result });
    return NextResponse.json({ ok: true, result });
  } catch {
    return NextResponse.json({ ok: false, message: "DNS records could not be read for this domain." }, { status: 502 });
  }
}
