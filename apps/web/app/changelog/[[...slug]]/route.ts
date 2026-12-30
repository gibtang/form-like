import { NextResponse, type NextRequest } from "next/server";

/**
 * /changelog moved to /updates (2026-12-30). Redirect every legacy URL —
 * the index and any subpaths — to its /updates equivalent with a permanent
 * 308 so indexed URLs keep their equity.
 */
export function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug?: string[] }> },
) {
  return params.then(({ slug }) =>
    NextResponse.redirect(
      new URL("/updates" + (slug?.length ? "/" + slug.join("/") : ""), request.url),
      308,
    ),
  );
}
