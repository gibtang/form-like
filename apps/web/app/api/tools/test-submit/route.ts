import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { lookup } from "node:dns/promises";
import { assertPublicHost, validateTargetUrl } from "@/lib/tools/validate-target";
import { diagnose, executeTestSubmission } from "@/lib/tools/test-submit";
import { clientIpFromHeaders, testSubmitLimited } from "@/lib/tools/rate-limit";
import { buildCurlSnippet, buildFetchSnippet } from "@/lib/tools/snippets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  target: z.string().min(1).max(2000),
  mode: z.enum(["urlencoded", "json"]),
  key: z.string().max(500).default(""),
  keyLocation: z.enum(["body", "header"]).default("body"),
  fields: z
    .array(z.object({ name: z.string().min(1).max(200), value: z.string().max(5000) }))
    .max(30)
    .default([]),
});

/**
 * Proxy POST for the free endpoint tester (issue #52). Runs server-side so
 * CORS and per-form origin whitelists cannot block the test. Safety: every
 * target passes the two-layer SSRF guard (textual URL checks, then DNS
 * resolution rejecting private/loopback/link-local addresses — including
 * every redirect hop, since redirects are followed manually), and each
 * client IP is capped at 20 proxied submissions per UTC day so the route
 * cannot serve as an open relay.
 */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "bad_request", message: "Invalid tester payload." }, { status: 400 });
  }
  const input = parsed.data;

  if (testSubmitLimited(clientIpFromHeaders(req.headers))) {
    return NextResponse.json(
      { ok: false, error: "rate_limited", message: "Daily test limit reached for your network. Try again tomorrow." },
      { status: 429 },
    );
  }

  const check = validateTargetUrl(input.target);
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: "blocked_target", message: check.reason }, { status: 400 });
  }
  const hostCheck = await assertPublicHost(check.url.hostname, (host) => lookup(host, { all: true, verbatim: true }));
  if (!hostCheck.ok) {
    return NextResponse.json({ ok: false, error: "blocked_target", message: hostCheck.reason }, { status: 400 });
  }

  // Every redirect hop must pass the same two-layer guard — textual checks
  // plus a fresh DNS resolution — or the hop is refused.
  const hopAllowed = async (url: string): Promise<boolean> => {
    const hop = validateTargetUrl(url);
    if (!hop.ok) return false;
    const hopHost = await assertPublicHost(hop.url.hostname, (host) => lookup(host, { all: true, verbatim: true }));
    return hopHost.ok;
  };

  try {
    const result = await executeTestSubmission({ ...input, allowRedirectTarget: hopAllowed });
    return NextResponse.json({
      ok: true,
      result: {
        status: result.status,
        statusText: result.statusText,
        body: result.body,
        contentType: result.contentType,
        durationMs: result.durationMs,
        finalUrl: result.finalUrl,
        diagnosis: diagnose(result.status, result.body),
      },
      snippets: {
        curl: buildCurlSnippet({ ...input, target: result.finalUrl }),
        fetch: buildFetchSnippet({ ...input, target: result.finalUrl }),
      },
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return NextResponse.json(
      {
        ok: false,
        error: "request_failed",
        message: aborted
          ? "The endpoint did not respond within 10 seconds."
          : "The request could not be completed — the endpoint refused the connection or the network failed.",
      },
      { status: 502 },
    );
  }
}
