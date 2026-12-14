import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Embed routes (issue #53) are framed by customer sites, so they get an
 * explicit allow-all frame-ancestors policy; everything else falls through
 * to the Auth.js authorized rules in authConfig (edge runtime: DB-free
 * authConfig only — do not import "@/auth" here, it pulls in the mongodb
 * client and breaks the Edge bundle).
 */
export default auth((req) => {
  if (req.nextUrl.pathname.startsWith("/embed")) {
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", "frame-ancestors *");
    // Superseded by frame-ancestors in modern browsers; neutralizes an
    // inherited XFO DENY for legacy clients.
    res.headers.set("X-Frame-Options", "ALLOWALL");
    return res;
  }
});
