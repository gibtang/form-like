import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { addressInfoOf, closeServer } from "./test-helpers";
import { diagnose, executeTestSubmission } from "./test-submit";

/**
 * Real-behavior tests (issue #52): the proxy runs against a local HTTP
 * server — no external calls. The local server is only reachable through
 * executeTestSubmission directly (the validator rightly refuses loopback
 * targets; its rejection cases live in validate-target.test.ts).
 */
let server: Server;
let baseUrl = "";
let lastSeen: { headers: IncomingHttpHeaders; body: string } | null = null;

before(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      lastSeen = { headers: req.headers, body: Buffer.concat(chunks).toString("utf8") };
      const path = req.url ?? "";
      if (path === "/redirect-in") {
        res.writeHead(302, { location: "/landing" });
        res.end();
      } else if (path === "/redirect-loop") {
        res.writeHead(302, { location: "/redirect-loop" });
        res.end();
      } else if (path === "/redirect-blocked") {
        // Points at a link-local address the route's guard must refuse.
        res.writeHead(302, { location: "http://169.254.169.254/latest" });
        res.end();
      } else if (path === "/unauthorized") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid_key", message: "Missing or invalid access key." }));
      } else if (path === "/closed") {
        res.writeHead(409, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "closed", message: "This form is closed." }));
      } else if (path === "/html") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<h1>ok 中文</h1>");
      } else {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, submissionId: "sub_test1" }));
      }
    });
    req.on("error", () => res.destroy());
  });
  const info = await addressInfoOf(server);
  baseUrl = `http://127.0.0.1:${info.port}`;
});

after(async () => {
  await closeServer(server);
});

const base = { mode: "json" as const, key: "flk_k", keyLocation: "header" as const, fields: [{ name: "name", value: "Ada" }] };

describe("executeTestSubmission — local server", () => {
  it("sends the documented JSON shape and reports success", async () => {
    const result = await executeTestSubmission({ ...base, target: `${baseUrl}/submit` });
    assert.equal(result.status, 200);
    assert.deepEqual(JSON.parse(result.body), { ok: true, submissionId: "sub_test1" });
    assert.equal(typeof result.durationMs, "number");
    assert.ok(result.durationMs >= 0);
    assert.equal(result.contentType, "application/json");
    // Header placement actually hit the wire.
    assert.equal(lastSeen?.headers["x-formlike-key"], "flk_k");
    assert.equal(lastSeen?.body, JSON.stringify({ name: "Ada" }));
  });

  it("captures a real 401 invalid_key response byte-for-byte", async () => {
    const result = await executeTestSubmission({ ...base, target: `${baseUrl}/unauthorized`, key: "wrong" });
    assert.equal(result.status, 401);
    assert.equal(JSON.parse(result.body).error, "invalid_key");
    assert.equal(diagnose(result.status, result.body).title, "The access key was rejected (401)");
  });

  it("captures 409 closed and maps the diagnosis", async () => {
    const result = await executeTestSubmission({ ...base, target: `${baseUrl}/closed` });
    assert.equal(result.status, 409);
    const diagnosis = diagnose(result.status, result.body);
    assert.ok(diagnosis.title.includes("closed"));
    assert.ok(diagnosis.detail.includes("409"));
  });

  it("passes urlencoded bodies with the key as a payload field", async () => {
    const result = await executeTestSubmission({
      target: `${baseUrl}/submit`,
      mode: "urlencoded",
      key: "flk_form",
      keyLocation: "body",
      fields: [{ name: "greeting", value: "中文 & special" }],
    });
    assert.equal(result.status, 200);
    const params = new URLSearchParams(lastSeen?.body ?? "");
    assert.equal(params.get("formlike_key"), "flk_form");
    assert.equal(params.get("greeting"), "中文 & special");
    assert.equal(lastSeen?.headers["content-type"], "application/x-www-form-urlencoded");
  });

  it("returns non-JSON bodies verbatim", async () => {
    const result = await executeTestSubmission({ ...base, target: `${baseUrl}/html` });
    assert.equal(result.status, 200);
    assert.equal(result.body, "<h1>ok 中文</h1>");
    assert.ok(result.contentType.includes("text/html"));
  });

  it("follows a safe redirect hop and reports the final URL", async () => {
    const result = await executeTestSubmission({
      ...base,
      target: `${baseUrl}/redirect-in`,
      allowRedirectTarget: (url) => url.startsWith(baseUrl),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(JSON.parse(result.body), { ok: true, submissionId: "sub_test1" });
    assert.equal(result.finalUrl, `${baseUrl}/landing`);
  });

  it("refuses a redirect that fails the caller's guard", async () => {
    const result = await executeTestSubmission({
      ...base,
      target: `${baseUrl}/redirect-blocked`,
      allowRedirectTarget: (url) => !url.includes("169.254.169.254"),
    });
    assert.notEqual(result.finalUrl, "http://169.254.169.254/latest");
    assert.match(result.body, /blocked by the tester's safety checks/);
  });

  it("stops an endless redirect loop", async () => {
    const result = await executeTestSubmission({
      ...base,
      target: `${baseUrl}/redirect-loop`,
      allowRedirectTarget: () => true,
    });
    assert.match(result.body, /Stopped after 3 redirects/);
  });

  it("surfaces connection failures as rejected requests", async () => {
    const dead = createServer((_req, res) => res.destroy());
    const info = await addressInfoOf(dead);
    await assert.rejects(executeTestSubmission({ ...base, target: `http://127.0.0.1:${info.port}/submit` }), Error);
    await closeServer(dead);
  });
});

describe("diagnose", () => {
  it("maps the five documented form-like error codes", () => {
    const cases: [number, string, RegExp][] = [
      [401, JSON.stringify({ ok: false, error: "invalid_key" }), /invalid_key/],
      [402, JSON.stringify({ ok: false, error: "quota_reached" }), /quota_reached/],
      [403, JSON.stringify({ ok: false, error: "origin_not_allowed" }), /origin_not_allowed/],
      [409, JSON.stringify({ ok: false, error: "closed" }), /closed/],
      [429, JSON.stringify({ ok: false, error: "rate_limited" }), /rate_limited/],
    ];
    for (const [status, body, pattern] of cases) {
      const diagnosis = diagnose(status, body);
      assert.ok(pattern.test(diagnosis.detail), `${status}: ${diagnosis.detail}`);
      assert.ok(/\(\d{3}\)/.test(diagnosis.title), status.toString());
    }
  });

  it("success with ok:true reads as accepted", () => {
    assert.equal(diagnose(200, JSON.stringify({ ok: true, submissionId: "sub_x" })).title, "Submission accepted");
  });

  it("non-JSON bodies fall back to status-based mapping", () => {
    assert.ok(diagnose(500, "<html>boom</html>").title.includes("500"));
    assert.ok(diagnose(405, "method not allowed").title.includes("405"));
    assert.equal(diagnose(418, "teapot").title, "Response 418");
  });
});
