import { describe, expect, it, beforeEach } from "vitest";
import { ObjectId } from "mongodb";
import { createHonoApp, type WorkerEnv } from "@/worker/app";
import { installFakeDb } from "./fake-db";
import { hashEndpointKey, HONEYPOT_FIELD } from "@/lib/endpoint";
import { sha256Hex } from "@/lib/crypto";
import { FREE_SUBMISSIONS_PER_MONTH } from "@/lib/billing";
import { Form, FormVersion, Submission, User, VerificationToken } from "@/lib/models";
import { newId } from "@/lib/ids";

// Real ids carry the <prefix><32-hex> shape lib/form-schema enforces.
const nameFieldId = newId("fld_");
const colorFieldId = newId("fld_");
const redOptionId = newId("opt_");
const blueOptionId = newId("opt_");
import type { FormDoc } from "@/lib/models";

/**
 * API contract tests: every public API route handler runs UNMODIFIED inside
 * the Hono worker app (same module code as the Next runtime), so the
 * status codes and JSON/error shapes asserted here are the production
 * contracts downstream clients depend on.
 */
const app = createHonoApp({} as WorkerEnv);
const db = installFakeDb();

beforeEach(() => {
  db.reset();
});

async function seedPublishedForm(): Promise<FormDoc> {
  const form = await Form.create({ formId: "frm_live", ownerId: new ObjectId().toString(), title: "Feedback" });
  await FormVersion.create({
    formId: form.formId,
    versionId: "ver_live",
    versionNumber: 1,
    definition: {
      title: "Feedback",
      description: null,
      fields: [
        { fieldId: nameFieldId, type: "short_text", label: "Name", description: null, required: true, options: null, ratingMax: null, conditionalRule: null },
        { fieldId: colorFieldId, type: "single_choice", label: "Color", description: null, required: false, options: [{ optionId: redOptionId, label: "Red" }, { optionId: blueOptionId, label: "Blue" }], ratingMax: null, conditionalRule: null },
      ],
    },
    publishedAt: new Date(),
  });
  await Form.updateOne({ formId: form.formId }, { $set: { status: "published", latestVersionId: "ver_live" } });
  return { ...form, status: "published", latestVersionId: "ver_live" };
}

function submitUrl(formId: string): string {
  return `/api/f/${formId}/submit`;
}

function endpointUrl(form: FormDoc): string {
  return `/api/endpoint/${form.formId}`;
}

function submitBody(versionId: string, answers: Record<string, unknown>): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ versionId, answers }),
  };
}

describe("POST /api/f/:formId/submit", () => {
  it("records a valid submission and answers {ok:true}", async () => {
    const form = await seedPublishedForm();
    const versionProbe = await FormVersion.findOne({ formId: form.formId, versionId: "ver_live" });
    console.log("PROBE", JSON.stringify(versionProbe?.definition).slice(0, 300), "ANSWERS", JSON.stringify({ nameFieldId, colorFieldId, redOptionId }));
    const res = await app.request(submitUrl(form.formId), submitBody("ver_live", { [nameFieldId]: "Ada", [colorFieldId]: redOptionId }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const stored = await Submission.find({ formId: form.formId }).lean();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.answers).toEqual([
      { fieldId: nameFieldId, value: "Ada", optionIds: [] },
      { fieldId: colorFieldId, value: null, optionIds: [redOptionId] },
    ]);
  });

  it("rejects a malformed payload with 400", async () => {
    const res = await app.request(submitUrl("frm_live"), {
      method: "POST",
      body: JSON.stringify({ versionId: "" }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "Invalid submission payload." });
  });

  it("404s an unknown form with the exact error shape", async () => {
    await seedPublishedForm();
    const res = await app.request(submitUrl("frm_nope"), submitBody("ver_live", { [nameFieldId]: "x" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, error: "This form does not accept submissions." });
  });

  it("409s a closed form", async () => {
    const form = await seedPublishedForm();
    await Form.updateOne({ formId: form.formId }, { $set: { status: "closed" } });
    const res = await app.request(submitUrl(form.formId), submitBody("ver_live", { [nameFieldId]: "x" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: "closed" });
  });

  it("404s an unknown version", async () => {
    const form = await seedPublishedForm();
    const res = await app.request(submitUrl(form.formId), submitBody("ver_ghost", { [nameFieldId]: "x" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, error: "Unknown form version." });
  });

  it("400s failed validation with the issue list", async () => {
    const form = await seedPublishedForm();
    const res = await app.request(submitUrl(form.formId), submitBody("ver_live", {}));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("validation_failed");
    expect(body.issues).toEqual([{ fieldId: nameFieldId, message: "This field is required." }]);
  });

  it("402s when the owner reached the free quota", async () => {
    const form = await seedPublishedForm();
    await User.create({ _id: new ObjectId(form.ownerId), email: "owner@example.com" });
    for (let i = 0; i < FREE_SUBMISSIONS_PER_MONTH; i++) {
      await Submission.create({ formId: form.formId, answers: [] });
    }
    const res = await app.request(submitUrl(form.formId), submitBody("ver_live", { [nameFieldId]: "x" }));
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({
      ok: false,
      error: "quota_reached",
      message: "This form has reached its free plan submission limit.",
    });
  });
});

describe("POST /api/endpoint/:formId", () => {
  async function seedEndpointForm(overrides: Partial<FormDoc> = {}): Promise<FormDoc> {
    return Form.create({
      title: "Static",
      ownerId: new ObjectId().toString(),
      status: "published",
      endpointEnabled: true,
      endpointKeyHash: hashEndpointKey("flk_secret"),
      ...overrides,
    });
  }

  const jsonPost = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

  it("accepts a JSON submission and returns the submissionId", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form!), jsonPost(
      { formlike_key: "flk_secret", email: "a@b.co", extra: 1 },
      { "x-formlike-key": "flk_secret" },
    ));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.submissionId).toBe("string");
  });

  it("401s without the access key", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form!), jsonPost({ email: "a@b.co" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "invalid_key", message: "Missing or invalid access key." });
  });

  it("403s a non-whitelisted origin", async () => {
    const form = await seedEndpointForm({ endpointWhitelist: ["good.site"] });
    const res = await app.request(endpointUrl(form!), jsonPost(
      { email: "a@b.co" },
      { "x-formlike-key": "flk_secret", origin: "https://evil.site" },
    ));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "origin_not_allowed", message: "This origin is not whitelisted for the form." });
  });

  it("409s a closed form", async () => {
    const form = await seedEndpointForm({ status: "closed" });
    const res = await app.request(endpointUrl(form!), jsonPost(
      { email: "a@b.co" },
      { "x-formlike-key": "flk_secret" },
    ));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: "closed", message: "This form is closed and no longer accepts submissions." });
  });

  it("404s when endpoint mode is off", async () => {
    const form = await seedEndpointForm({ endpointEnabled: false });
    const res = await app.request(endpointUrl(form!), jsonPost(
      { email: "a@b.co" },
      { "x-formlike-key": "flk_secret" },
    ));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, error: "not_found", message: "This endpoint does not accept submissions." });
  });

  it("400s an empty submission", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form!), jsonPost(
      {},
      { "x-formlike-key": "flk_secret" },
    ));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "no_fields", message: "No submission fields were provided." });
  });

  it("gives honeypot bots a fake success and stores nothing", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form!), jsonPost(
      { email: "bot@bot", [HONEYPOT_FIELD]: "gotcha" },
      { "x-formlike-key": "flk_secret" },
    ));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await Submission.find({}).lean()).toHaveLength(0);
  });

  it("urlencoded HTML flow redirects 303 to the hosted result page", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "text/html", "x-formlike-key": "flk_secret" },
      body: new URLSearchParams({ formlike_key: "flk_secret", email: "a@b.co" }).toString(),
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/endpoint-done\?c=ok$/);
  });

  it("urlencoded JSON flow returns ok:true", async () => {
    const form = await seedEndpointForm();
    const res = await app.request(endpointUrl(form), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "x-formlike-key": "flk_secret" },
      body: new URLSearchParams({ formlike_key: "flk_secret", email: "a@b.co" }).toString(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.submissionId).toBe("string");
  });
});

describe("GET /api/endpoint/:formId", () => {
  it("renders the hosted result page for a code", async () => {
    const form = await Form.create({ title: "Static", status: "published", endpointEnabled: true });
    const res = await app.request(`/api/endpoint/${form.formId}?c=closed`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("This form is closed");
  });
});

describe("GET /api/verify", () => {
  it("redirects to /login?verified=1 with a valid token", async () => {
    const user = await User.create({ email: "v@example.com" });
    await VerificationToken.create({
      userId: user._id.toString(),
      tokenHash: sha256Hex("tok_abc"),
      purpose: "verify",
      expiresAt: new Date(Date.now() + 60_000),
    });
    const res = await app.request("/api/verify?token=tok_abc");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/login\?verified=1$/);
  });

  it("redirects with verified=0 on a bad token", async () => {
    const res = await app.request("/api/verify?token=nope");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/login\?verified=0$/);
  });
});

describe("GET /api/dashboard/forms/:formId/submissions/export", () => {
  it("401s without a session", async () => {
    const res = await app.request("/api/dashboard/forms/frm_live/submissions/export");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not signed in" });
  });
});

describe("POST /api/tools/test-submit", () => {
  it("400s an invalid payload", async () => {
    const res = await app.request("/api/tools/test-submit", {
      method: "POST",
      body: JSON.stringify({ target: 42 }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "bad_request", message: "Invalid tester payload." });
  });

  it("blocks private targets with blocked_target", async () => {
    const res = await app.request("/api/tools/test-submit", {
      method: "POST",
      body: JSON.stringify({ target: "http://127.0.0.1:3000/hook", mode: "json", fields: [] }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("blocked_target");
  });
});

describe("POST /api/tools/deliverability-check", () => {
  it("400s an invalid domain with the exact message", async () => {
    const res = await app.request("/api/tools/deliverability-check", {
      method: "POST",
      body: JSON.stringify({ domain: "not_a_domain" }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, message: "Enter a valid public domain name." });
  });
});

describe("GET /api/auth/* (NextAuth catch-all)", () => {
  it("exposes the Auth.js provider list", async () => {
    process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
    const res = await app.request("/api/auth/providers");
    expect(res.status).toBe(200);
    const providers = await res.json() as Record<string, { id: string }>;
    expect(Object.keys(providers).sort()).toEqual(["credentials", "google"]);
  });
});
