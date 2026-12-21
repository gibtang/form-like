import { NextResponse, type NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { httpsOriginFor } from "@/lib/https-redirect";

const { auth } = NextAuth(authConfig);

/**
 * Issue #77: http requests to form-like.com must 301 to https — see
 * lib/https-redirect.ts for the rule. Runs before auth so search crawlers
 * hitting http:// never get a 200.
 */

/**
 * Embed routes (issue #53) are framed by customer sites, so they get an
 * explicit allow-all frame-ancestors policy; everything else falls through
 * to the Auth.js authorized rules in authConfig (edge runtime: DB-free
 * authConfig only — do not import "@/auth" here, it pulls in the mongodb
 * client and breaks the Edge bundle).
 */
const authMiddleware = auth((req) => {
  if (req.nextUrl.pathname.startsWith("/embed")) {
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", "frame-ancestors *");
    // Superseded by frame-ancestors in modern browsers; neutralizes an
    // inherited XFO DENY for legacy clients.
    res.headers.set("X-Frame-Options", "ALLOWALL");
    return res;
  }
});

export default function middleware(req: NextRequest) {
  const origin = httpsOriginFor((name) => req.headers.get(name), req.nextUrl.protocol);
  if (origin) {
    return NextResponse.redirect(
      new URL(`${origin}${req.nextUrl.pathname}${req.nextUrl.search}`),
      301,
    );
  }
  return authMiddleware(req, {});
}
