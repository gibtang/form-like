/**
 * The actual proxied request for the endpoint tester (issue #52). Runs in the
 * node runtime; never auto-follows redirects — every hop comes back through
 * the caller's validator so a public URL cannot bounce the proxy into an
 * internal range. Response bodies are capped so a huge or streaming target
 * cannot exhaust the worker.
 */
export const TEST_SUBMIT_TIMEOUT_MS = 10_000;
export const MAX_RESPONSE_BODY_BYTES = 20_000;
const MAX_REDIRECT_HOPS = 3;

export interface TestSubmitResult {
  status: number;
  statusText: string;
  contentType: string;
  body: string;
  durationMs: number;
  /** URL the final response came from (differs from the target on redirects). */
  finalUrl: string;
}

export interface ExecuteOptions {
  target: string;
  mode: "urlencoded" | "json";
  key: string;
  keyLocation: "body" | "header";
  fields: { name: string; value: string }[];
  /** Called for each redirect Location; false (or a rejecting promise)
   * refuses the hop. Awaited, so guards can re-run DNS checks per hop. */
  allowRedirectTarget?: (url: string) => boolean | Promise<boolean>;
  signal?: AbortSignal;
}

/** Sends one test submission and captures status, timing, and capped body. */
export async function executeTestSubmission(options: ExecuteOptions): Promise<TestSubmitResult> {
  const started = Date.now();
  let currentTarget = options.target;
  let hops = 0;

  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TEST_SUBMIT_TIMEOUT_MS);
    const abort = () => controller.abort();
    options.signal?.addEventListener("abort", abort);

    let res: Response;
    try {
      res = await fetch(currentTarget, {
        method: "POST",
        redirect: "manual",
        headers: requestHeaders(options),
        body: requestBody(options),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) {
        return capture(res, currentTarget, started, "Redirect carried no Location header.");
      }
      const next = new URL(location, currentTarget).toString();
      hops += 1;
      if (hops > MAX_REDIRECT_HOPS) {
        return capture(res, currentTarget, started, `Stopped after ${MAX_REDIRECT_HOPS} redirects.`);
      }
      if (options.allowRedirectTarget && !(await options.allowRedirectTarget(next))) {
        return capture(res, currentTarget, started, "Redirect target was blocked by the tester's safety checks.");
      }
      currentTarget = next;
      continue;
    }

    return capture(res, currentTarget, started);
  }
}

async function capture(res: Response, finalUrl: string, started: number, forcedBody?: string): Promise<TestSubmitResult> {
  const contentType = res.headers.get("content-type") ?? "";
  let body = forcedBody ?? "";
  if (!forcedBody) {
    try {
      const buffer = await res.arrayBuffer();
      const sliced = buffer.byteLength > MAX_RESPONSE_BODY_BYTES ? buffer.slice(0, MAX_RESPONSE_BODY_BYTES) : buffer;
      body = new TextDecoder().decode(sliced);
      if (buffer.byteLength > MAX_RESPONSE_BODY_BYTES) body += `\n… [truncated ${buffer.byteLength - MAX_RESPONSE_BODY_BYTES} bytes]`;
    } catch {
      body = "";
    }
  }
  return {
    status: res.status,
    statusText: res.statusText,
    contentType,
    body,
    durationMs: Date.now() - started,
    finalUrl,
  };
}

function requestHeaders(options: ExecuteOptions): Record<string, string> {
  const headers: Record<string, string> = {};
  if (options.mode === "json") {
    headers["Content-Type"] = "application/json";
    if (options.key && options.keyLocation === "header") headers["X-Formlike-Key"] = options.key;
  } else {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    if (options.key && options.keyLocation === "header") headers["X-Formlike-Key"] = options.key;
  }
  return headers;
}

function requestBody(options: ExecuteOptions): string {
  if (options.mode === "json") {
    const obj: Record<string, string> = {};
    if (options.key && options.keyLocation === "body") obj.formlike_key = options.key;
    for (const field of options.fields) obj[field.name] = field.value;
    return JSON.stringify(obj);
  }
  const params = new URLSearchParams();
  if (options.key && options.keyLocation === "body") params.set("formlike_key", options.key);
  for (const field of options.fields) params.set(field.name, field.value);
  return params.toString();
}

export interface Diagnosis {
  title: string;
  detail: string;
}

/**
 * Plain-English mapping for form-like's documented error codes (401
 * invalid_key, 402 quota_reached, 403 origin_not_allowed, 409 closed, 429
 * rate_limited) plus the other endpoint-mode responses. Reads the response
 * body's error field when the target speaks JSON; falls back to status.
 */
export function diagnose(status: number, body: string): Diagnosis {
  let code = "";
  let okFlag: unknown;
  try {
    const parsed = JSON.parse(body) as { error?: unknown; ok?: unknown };
    if (typeof parsed.error === "string") code = parsed.error;
    okFlag = parsed.ok;
  } catch {
    // Non-JSON target — status-based mapping below.
  }

  const byCode: Record<string, Diagnosis> = {
    invalid_key: {
      title: "The access key was rejected (401)",
      detail:
        "The endpoint answered 401 invalid_key. The key is missing, mistyped, or was revoked — generate a new one in the form's Endpoint mode panel and copy it exactly.",
    },
    quota_reached: {
      title: "The form owner's plan limit is hit (402)",
      detail:
        "The endpoint answered 402 quota_reached. The form reached its free-plan submission cap, so submissions are refused until the owner upgrades or the monthly reset.",
    },
    origin_not_allowed: {
      title: "This origin is not whitelisted (403)",
      detail:
        "The endpoint answered 403 origin_not_allowed. The form restricts submissions to whitelisted origins; add the site you will submit from (scheme host, e.g. example.com) to the form's whitelist, or clear the whitelist.",
    },
    closed: {
      title: "The form is closed (409)",
      detail: "The endpoint answered 409 closed. The creator closed this form; reopen it from the dashboard to accept submissions.",
    },
    upload_requires_pro: {
      title: "File uploads need Pro (422)",
      detail: "The endpoint answered 422 upload_requires_pro. File fields require the Pro plan.",
    },
    rate_limited: {
      title: "Rate limited (429)",
      detail: "The endpoint answered 429 rate_limited. More than 30 submissions per minute for this form — wait a moment and resend.",
    },
    not_found: {
      title: "Endpoint not found (404)",
      detail:
        "The endpoint answered 404 not_found. Check the form id in the URL and that Endpoint mode is enabled for that form.",
    },
  };

  const byStatus: Record<number, Diagnosis> = {
    400: { title: "Bad request (400)", detail: "The endpoint rejected the request body. Check field names and that the body mode matches the target's expectations." },
    405: { title: "Method not allowed (405)", detail: "The endpoint does not accept POST on this URL. Double-check the path." },
  };

  const known = code ? byCode[code] : undefined;
  if (known) return known;
  if (status >= 200 && status < 300) {
    if (okFlag === true) {
      return {
        title: "Submission accepted",
        detail: "The endpoint accepted the submission (ok:true). Everything is wired correctly — fields landed as a real submission.",
      };
    }
    return { title: `Success (${status})`, detail: "The endpoint answered with a success status. No ok:true flag was present — verify in the form's dashboard that the submission arrived." };
  }
  if (byStatus[status]) return byStatus[status];
  if (status >= 500) {
    return { title: `Server error (${status})`, detail: "The target's server failed handling the request. This is on the endpoint side — retry once to rule out a blip." };
  }
  return { title: `Response ${status} ${code}`.trim(), detail: "The endpoint answered with an unrecognized response. The raw body below is exactly what it returned." };
}
