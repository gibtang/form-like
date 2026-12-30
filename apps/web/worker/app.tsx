// Must run before the app graph (react-dom/server.browser) initializes.
import "./messagechannel-polyfill";
import { Hono, type Context } from "hono";
import { setWorkerDbScope } from "../lib/db";
import { httpsOriginFor } from "../lib/https-redirect";
import { attachDbClient, installWorkerDbScope } from "./db-runtime";
import { renderDocument, resolveHead, type HeadMeta, type Island } from "./document";
import { createRequestContext, runWithRequestContext, type RequestContext } from "./request-context";
import { NextRequest } from "./next-shims/server";
import { readSession } from "./session";
import {
  callRoute,
  isNextNotFoundError,
  isNextRedirectError,
  type MetadataLike,
  type PageProps,
  type PageRoute,
  type RouteParams,
  type RouteSearchParams,
} from "./route-types";
import { scheduleFlush } from "./api";
import { runServerAction } from "./action-bridge";

import * as submitRoute from "../app/api/f/[formId]/submit/route";
import * as endpointRoute from "../app/api/endpoint/[formId]/route";
import * as verifyRoute from "../app/api/verify/route";
import * as exportRoute from "../app/api/dashboard/forms/[formId]/submissions/export/route";
import * as testSubmitRoute from "../app/api/tools/test-submit/route";
import * as deliverabilityRoute from "../app/api/tools/deliverability-check/route";
import * as mcpRoute from "../app/api/mcp/route";
import * as authRoute from "../app/api/auth/[...nextauth]/route";
import * as llmsRoute from "../app/llms.txt/route";
import * as llmsFullRoute from "../app/llms-full.txt/route";
import robotsEntries from "../app/robots";
import sitemapEntries from "../app/sitemap";

import HomePage, { metadata as homeMetadata } from "../app/page";
import PricingPage, { metadata as pricingMetadata } from "../app/pricing/page";
import PrivacyPage, { metadata as privacyMetadata } from "../app/privacy/page";
import TermsPage, { metadata as termsMetadata } from "../app/terms/page";
import UpdatesPage, { metadata as updatesMetadata } from "../app/updates/page";
import ClaimPage from "../app/claim/page";
import LoginPage from "../app/(auth)/login/page";
import SignupPage from "../app/(auth)/signup/page";
import ForgotPasswordPage from "../app/(auth)/forgot-password/page";
import ResetPasswordPage from "../app/(auth)/reset-password/page";
import TemplatesPage, { metadata as templatesMetadata } from "../app/templates/page";
import TemplateDetailPage, { generateMetadata as templateDetailMetadata } from "../app/templates/[id]/page";
import SdkPage, { metadata as sdkMetadata } from "../app/sdk/page";
import EmbedIndexPage, { metadata as embedIndexMetadata } from "../app/embed/page";
import EmbedFormPage, { metadata as embedFormMetadata } from "../app/embed/[formId]/page";
import PublicFormPage, { generateMetadata as publicFormMetadata } from "../app/f/[formId]/page";
import HtmlFormToEmailPage, { metadata as htmlFormToEmailMetadata } from "../app/html-form-to-email/page";
import FormBackendPage, { metadata as formBackendMetadata } from "../app/form-backend-for-static-sites/page";
import FormspreeAlternativePage, { metadata as formspreeAlternativeMetadata } from "../app/formspree-alternative/page";
import Web3FormsAlternativePage, { metadata as web3formsAlternativeMetadata } from "../app/web3forms-alternative/page";
import SchemaConverterPage, { metadata as schemaConverterMetadata } from "../app/tools/schema-converter/page";
import EndpointTesterPage, { metadata as endpointTesterMetadata } from "../app/tools/endpoint-tester/page";
import WcagCheckerPage, { metadata as wcagCheckerMetadata } from "../app/tools/wcag-checker/page";
import PricingCalculatorPage, { metadata as pricingCalculatorMetadata } from "../app/tools/pricing-calculator/page";
import DeliverabilityCheckerPage, { metadata as deliverabilityCheckerMetadata } from "../app/tools/deliverability-checker/page";
import MigrationConverterPage, { metadata as migrationConverterMetadata } from "../app/tools/migration-converter/page";
import DashboardPage from "../app/dashboard/page";
import DashboardSettingsPage from "../app/dashboard/settings/page";
import FormEditorPage from "../app/dashboard/forms/[formId]/page";
import SubmissionsPage from "../app/dashboard/forms/[formId]/submissions/page";
import SubmissionDetailPage from "../app/dashboard/forms/[formId]/submissions/[submissionId]/page";

installWorkerDbScope();

export type WorkerEnv = {
  [key: string]: string | undefined;
  AUTH_SECRET?: string;
  MONGODB_URI?: string;
  BASE_URL?: string;
  GA_MEASUREMENT_ID?: string;
};

export type AppContext = Context<{ Bindings: WorkerEnv }>;

const html = (body: string, status = 200, extraHeaders: Record<string, string> = {}): Response =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...extraHeaders } });

function absoluteRedirect(c: AppContext, location: string, status = 307): Response {
  const url = new URL(location, c.req.url);
  return new Response(null, { status, headers: { location: url.toString() } });
}

// Trailing-slash normalization like Next's default (trailingSlash false):
// 308 to the stripped path with an absolute same-origin Location.
function normalizedPath(c: AppContext): Response | null {
  const url = new URL(c.req.url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    const stripped = url.pathname.replace(/\/+$/, "") || "/";
    return c.redirect(`${url.origin}${stripped}${url.search}`, 308);
  }
  return null;
}

// lib/https-redirect.ts: production hosts over http 301 to https (issue #77).
/** www host must not serve 200 alongside the apex (issue #97): one 301 to
 * the canonical apex origin, path and query preserved. */
function wwwApexRedirect(c: AppContext): Response | null {
  const url = new URL(c.req.url);
  if (!url.hostname.startsWith("www.")) return null;
  const base = process.env.BASE_URL ?? "";
  let target: string;
  try {
    target = base ? new URL(base).origin : "";
  } catch {
    target = "";
  }
  if (!target || url.origin === target) return null;
  return c.redirect(`${target}${url.pathname}${url.search}`, 301);
}

function httpsRedirect(c: AppContext): Response | null {
  const url = new URL(c.req.url);
  const origin = httpsOriginFor((name) => c.req.header(name) ?? null, url.protocol);
  if (!origin) return null;
  return c.redirect(`${origin}${url.pathname}${url.search}`, 301);
}

async function sessionOf(c: AppContext): Promise<{ user: { id?: string; email?: string | null } } | null> {
  const session = await readSession(c.env?.AUTH_SECRET, c.req.header("cookie") ?? null);
  return session ? { user: session } : null;
}

function headFrom(metadata: MetadataLike | undefined): HeadMeta {
  return resolveHead(metadata);
}

/** Renders a Next page component + its metadata through the worker document
 * shell, translating Next's control-flow errors (notFound/redirect) into
 * the responses the Next runtime would produce. */
async function renderPage(
  c: AppContext,
  route: PageRoute,
  params: RouteParams,
  searchParams: RouteSearchParams = {},
  extraHeaders: Record<string, string> = {},
  island?: Island | undefined,
): Promise<Response> {
  const ctx: RequestContext = createRequestContext(c.req.raw.headers, new URL(c.req.url));
  attachDbClient(ctx);
  try {
    const props: PageProps = {
      params: Promise.resolve(params),
      searchParams: Promise.resolve(searchParams),
    };
    return await runWithRequestContext(ctx, async () => {
      let metadata: MetadataLike | undefined;
      try {
        metadata = typeof route.metadata === "function"
          ? (await callRoute(route.metadata, props)) as MetadataLike
          : route.metadata as MetadataLike | undefined;
      } catch (error) {
        if (!isNextNotFoundError(error) && !isNextRedirectError(error)) throw error;
        return controlFlowResponse(c, error);
      }
      let tree: React.ReactNode;
      try {
        tree = (await callRoute(route.page, props)) as React.ReactNode;
      } catch (error) {
        if (isNextNotFoundError(error) || isNextRedirectError(error)) return controlFlowResponse(c, error);
        throw error;
      }
      const body = await renderDocument(headFrom(metadata), tree, island);
      const response = html(body, 200, extraHeaders);
      scheduleFlush(c, ctx);
      return response;
    });
  } catch (error) {
    if (isNextNotFoundError(error) || isNextRedirectError(error)) return controlFlowResponse(c, error);
    throw error;
  }
}

function controlFlowResponse(c: AppContext, error: unknown): Response {
  if (isNextRedirectError(error)) {
    const location = (error as Error & { digest?: string }).digest!.split(";")[1];
    if (location) return absoluteRedirect(c, location, 307);
    return html(notFoundBody(), 404, { "cache-control": "no-store" });
  }
  return html(notFoundBody(), 404, { "cache-control": "no-store" });
}

function notFoundBody(): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>404: This page could not be found</title><meta name="robots" content="noindex"/><link rel="stylesheet" href="/globals.css"/></head><body><div style="font-family:system-ui,sans-serif;text-align:center;padding:96px 24px"><h2 style="font-size:28px;margin:0 0 12px">404</h2><p style="margin:0;color:#666">This page could not be found.</p></div></body></html>`;
}

const page = (pageComponent: PageRoute["page"], metadata?: PageRoute["metadata"]): PageRoute => ({ page: pageComponent, metadata });

const pathParams = (c: AppContext): RouteParams => c.req.param() as RouteParams;

export function createHonoApp(env: WorkerEnv): Hono<{ Bindings: WorkerEnv }> {
  void env;
  const app = new Hono<{ Bindings: WorkerEnv }>();

  // Middleware order mirrors the Next edge middleware: https redirect first
  // (issue #77), then trailing-slash normalization, then auth/CSP policy.
  app.use("*", async (c, next) => {
    const early = wwwApexRedirect(c) ?? httpsRedirect(c) ?? normalizedPath(c);
    if (early) return early;
    await next();
  });
  app.use("*", async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const session = await sessionOf(c);
    // authConfig.callbacks.authorized: dashboard is protected; login/signup
    // bounce an authenticated user to their next target.
    if (!session && path.startsWith("/dashboard")) {
      return absoluteRedirect(c, `/login?callbackUrl=${encodeURIComponent(new URL(c.req.url).toString())}`, 307);
    }
    if (session && (path === "/login" || path === "/signup")) {
      const next = new URL(c.req.url).searchParams.get("next");
      const target = next && /^\/(?!\/)/.test(next) ? next : "/dashboard";
      return absoluteRedirect(c, target, 307);
    }
    await next();
    // Embed routes (issue #53) are framed by customer sites: allow-all
    // frame-ancestors, neutralizing an inherited XFO DENY.
    if (path === "/embed" || path.startsWith("/embed/")) {
      c.res.headers.set("content-security-policy", "frame-ancestors *");
      c.res.headers.set("x-frame-options", "ALLOWALL");
    }
  });

  // --- API route modules (unchanged contract surface) ---
  mountAuth(app);
  app.post("/api/f/:formId/submit", (c) => handleRouteModule(c, submitRoute));
  app.on(["GET", "POST"], "/api/endpoint/:formId", (c) => handleRouteModule(c, endpointRoute));
  app.get("/api/verify", (c) => handleRouteModule(c, verifyRoute));
  app.get("/api/dashboard/forms/:formId/submissions/export", (c) => handleRouteModule(c, exportRoute));
  app.post("/api/tools/test-submit", (c) => handleRouteModule(c, testSubmitRoute));
  app.post("/api/tools/deliverability-check", (c) => handleRouteModule(c, deliverabilityRoute));
  app.on(["GET", "POST", "DELETE"], "/api/mcp", (c) => handleRouteModule(c, mcpRoute));
  app.get("/llms.txt", (c) => handleRouteModule(c, llmsRoute));
  app.get("/llms-full.txt", (c) => handleRouteModule(c, llmsFullRoute));

  // --- Actions bridge for hydrated islands ("use server" RPC) ---
  app.post("/__actions", async (c) => {
    const moduleKey = c.req.query("m") ?? "";
    const exportName = c.req.query("f") ?? "";
    const contentType = c.req.header("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = await c.req.json().catch(() => ({ args: [] })) as { args?: unknown[] };
      return runServerAction(moduleKey, exportName, null, body.args ?? []);
    }
    const form = await c.req.formData();
    const prev = form.get("__prev");
    form.delete("__prev");
    let prevState: unknown = null;
    try {
      prevState = typeof prev === "string" && prev !== "" ? JSON.parse(prev) : null;
    } catch {
      prevState = null;
    }
    return runServerAction(moduleKey, exportName, form, [prevState, form]);
  });

  // --- Metadata routes ---
  app.get("/robots.txt", (c) => {
    void c;
    return new Response(serializeRobots(robotsEntries()), {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  });
  app.get("/sitemap.xml", async () => new Response(serializeSitemap(await sitemapEntries()), {
    headers: { "content-type": "application/xml; charset=utf-8" },
  }));
  app.get("/ads.txt", () => new Response("google.com, pub-9773957850101611, DIRECT, f08c47fec0942fa0\n", {
    headers: { "content-type": "text/plain; charset=utf-8" },
  }));

  // --- Pages: same route precedence as the Next app router ---
  app.get("/", (c) => renderPage(c, page(HomePage, homeMetadata), {}));
  app.get("/pricing", (c) => renderPage(c, page(PricingPage, pricingMetadata), {}));
  app.get("/privacy", (c) => renderPage(c, page(PrivacyPage, privacyMetadata), {}));
  app.get("/terms", (c) => renderPage(c, page(TermsPage, termsMetadata), {}));
  app.get("/updates", (c) => renderPage(c, page(UpdatesPage, updatesMetadata), {}));
  app.get("/changelog", (c) => c.redirect(new URL("/updates", c.req.url).toString(), 308));
  // app/create/page.tsx builds its STARTER form (newId → crypto.randomBytes)
  // at module scope; workerd forbids random values in global scope, so this
  // route module is imported lazily inside the handler (evaluated on first
  // request, exactly like the Next dev/prod route initialization it mirrors).
  app.get("/create", async (c) => {
    const { default: CreatePage } = await import("../app/create/page");
    return renderPage(c, page(CreatePage), {});
  });
  app.get("/claim", (c) => renderPage(c, page(ClaimPage), {}, searchParamsOf(c)));
  app.get("/login", (c) => renderPage(c, page(LoginPage), {}, searchParamsOf(c), {}, authIsland("login", c)));
  app.get("/signup", (c) => renderPage(c, page(SignupPage), {}, searchParamsOf(c), {}, authIsland("signup", c)));
  app.get("/forgot-password", (c) => renderPage(c, page(ForgotPasswordPage), {}, searchParamsOf(c)));
  app.get("/reset-password", (c) => renderPage(c, page(ResetPasswordPage), {}, searchParamsOf(c)));
  app.get("/templates", (c) => renderPage(c, page(TemplatesPage, templatesMetadata), {}));
  app.get("/templates/:id", (c) => renderPage(c, page(TemplateDetailPage, templateDetailMetadata), pathParams(c)));
  app.get("/sdk", (c) => renderPage(c, page(SdkPage, sdkMetadata), {}));
  app.get("/embed", (c) => renderPage(c, page(EmbedIndexPage, embedIndexMetadata), {}));
  app.get("/embed/:formId", (c) => renderPage(c, page(EmbedFormPage, embedFormMetadata), pathParams(c)));
  app.get("/f/:formId", (c) => publicFormRoute(c));
  app.get("/html-form-to-email", (c) => renderPage(c, page(HtmlFormToEmailPage, htmlFormToEmailMetadata), {}));
  app.get("/form-backend-for-static-sites", (c) => renderPage(c, page(FormBackendPage, formBackendMetadata), {}));
  app.get("/formspree-alternative", (c) => renderPage(c, page(FormspreeAlternativePage, formspreeAlternativeMetadata), {}));
  app.get("/web3forms-alternative", (c) => renderPage(c, page(Web3FormsAlternativePage, web3formsAlternativeMetadata), {}));
  app.get("/tools/schema-converter", async (c) => renderPage(c, page(SchemaConverterPage, schemaConverterMetadata), {}, {}, {}, {
    entry: "schema-converter",
    props: { authed: !!(await sessionOf(c)), origin: process.env.BASE_URL ?? new URL(c.req.url).origin },
  }));
  app.get("/tools/endpoint-tester", (c) => renderPage(c, page(EndpointTesterPage, endpointTesterMetadata), {}, {}, {}, {
    entry: "tools",
    props: { page: "endpoint-tester", authed: false, origin: "" },
  }));
  app.get("/tools/wcag-checker", (c) => renderPage(c, page(WcagCheckerPage, wcagCheckerMetadata), {}, {}, {}, {
    entry: "tools",
    props: { page: "wcag-checker", authed: false, origin: "" },
  }));
  app.get("/tools/pricing-calculator", (c) => renderPage(c, page(PricingCalculatorPage, pricingCalculatorMetadata), {}, {}, {}, {
    entry: "tools",
    props: { page: "pricing-calculator", authed: false, origin: "" },
  }));
  app.get("/tools/deliverability-checker", (c) => renderPage(c, page(DeliverabilityCheckerPage, deliverabilityCheckerMetadata), {}, {}, {}, {
    entry: "tools",
    props: { page: "deliverability-checker", authed: false, origin: "" },
  }));
  app.get("/tools/migration-converter", (c) => renderPage(c, page(MigrationConverterPage, migrationConverterMetadata), {}, {}, {}, {
    entry: "tools",
    props: { page: "migration-converter", authed: false, origin: "" },
  }));

  app.get("/dashboard", (c) => renderPage(c, page(DashboardPage), {}));
  app.get("/dashboard/settings", (c) => renderPage(c, page(DashboardSettingsPage), {}));
  app.get("/dashboard/forms/:formId", (c) => dashboardFormRoute(c));
  app.get("/dashboard/forms/:formId/submissions", (c) => renderPage(c, page(SubmissionsPage), pathParams(c)));
  app.get("/dashboard/forms/:formId/submissions/:submissionId", (c) => renderPage(c, page(SubmissionDetailPage), pathParams(c)));

  // Next 404s every unmatched request (real 404s, no SPA fallback).
  app.all("*", (c) => html(notFoundBody(), 404, { "cache-control": "no-store" }));

  return app;
}

/** Computes the /f/[formId] island props (same queries the page module
 * makes) and renders the page with the fill-flow island attached. */
async function publicFormRoute(c: AppContext): Promise<Response> {
  const formId = pathParams(c).formId as string;
  let island: Island | undefined;
  try {
    const { Form, FormVersion } = await import("../lib/models");
    const { formDefinitionSchema } = await import("../lib/form-schema");
    const ctx = createRequestContext(c.req.raw.headers, new URL(c.req.url));
    await runWithRequestContext(ctx, async () => {
      const form = await Form.findOne({ formId, status: { $in: ["published", "closed"] } });
      if (form && form.status === "published" && form.latestVersionId) {
        const version = await FormVersion.findOne({ formId: form.formId, versionId: form.latestVersionId });
        const parsed = version ? formDefinitionSchema.safeParse(version.definition) : null;
        if (parsed?.success) {
          island = {
            entry: "public-form",
            props: { formId: form.formId, versionId: version?.versionId ?? "", definition: parsed.data },
          };
        }
      }
    });
    scheduleFlush(c, ctx);
  } catch {
    // island props unavailable → page renders SSR-only (as before hydration)
  }
  const routeParams: RouteParams = { formId };
  return renderPage(c, page(PublicFormPage, publicFormMetadata), routeParams, {}, {}, island as Island | undefined);
}

/** Serializes the FormEditorPage props for the editor island (same queries
 * and fallbacks as the page module). */
async function dashboardFormRoute(c: AppContext): Promise<Response> {
  const formId = pathParams(c).formId as string;
  const base = process.env.BASE_URL ?? new URL(c.req.url).origin;
  let island: Island | undefined;
  try {
    const { requireUser } = await import("../lib/auth-user");
    const { connectDb } = await import("../lib/db");
    const { Form, FormVersion } = await import("../lib/models");
    const { isPro } = await import("../lib/billing");
    const { formDefinitionSchema } = await import("../lib/form-schema");
    const ctx = createRequestContext(c.req.raw.headers, new URL(c.req.url));
    await runWithRequestContext(ctx, async () => {
      const user = await requireUser();
      if (!user) return;
      await connectDb();
      const form = await Form.findOne({ formId, ownerId: String(user._id) });
      if (!form) return;
      const parsed = formDefinitionSchema.safeParse(form.draft);
      const latest = form.latestVersionId
        ? await FormVersion.findOne({ formId: form.formId, versionId: form.latestVersionId })
        : null;
      island = {
        entry: "dashboard-form",
        props: {
          mode: "owner",
          formId,
          initialDefinition: parsed.success ? parsed.data : { title: "Untitled form", description: null, fields: [] },
          notifyEmail: form.notifyEmail ?? null,
          notifyEnabled: form.emailNotifications === true,
          notifyDisabledReason: form.notificationsDisabledReason ?? null,
          endpoint: {
            enabled: form.endpointEnabled === true,
            hasKey: Boolean(form.endpointKeyHash),
            whitelist: form.endpointWhitelist ?? [],
          },
          embed: { pro: isPro(user) },
          origin: base,
          lifecycle: {
            status: form.status,
            latestVersionNumber: latest?.versionNumber ?? null,
            publicUrl: form.latestVersionId ? `${base}/f/${form.formId}` : null,
            title: form.title,
          },
        },
      };
    });
    scheduleFlush(c, ctx);
  } catch {
    // island props unavailable → SSR-only editor markup (interactivity off)
  }
  return renderPage(c, page(FormEditorPage), { formId } as RouteParams, {}, {}, island as Island | undefined);
}

function authIsland(pageName: "login" | "signup", c: AppContext): Island {
  const next = new URL(c.req.url).searchParams.get("next") ?? null;
  return { entry: "auth", props: { page: pageName, next: next && /^\/(?!\/)/.test(next) ? next : null } };
}

function searchParamsOf(c: AppContext): RouteSearchParams {
  return Object.fromEntries(new URL(c.req.url).searchParams.entries());
}

type ModuleHandler = { [method: string]: unknown };

async function handleRouteModule(c: AppContext, module: ModuleHandler): Promise<Response> {
  const method = c.req.method === "HEAD" ? "GET" : c.req.method;
  const handler = module[method];
  if (typeof handler !== "function") {
    return new Response(null, { status: 405, headers: { allow: Object.keys(module).join(", ") } });
  }
  const ctx = createRequestContext(c.req.raw.headers, new URL(c.req.url));
  attachDbClient(ctx);
  const params = Promise.resolve(c.req.param() as Record<string, string>);
  const response = await runWithRequestContext(ctx, () =>
    (handler as (req: NextRequest, routeCtx: { params: Promise<Record<string, string>> }) => Promise<Response>)(
      new NextRequest(c.req.raw),
      { params },
    ));
  scheduleFlush(c, ctx);
  return response;
}

function mountAuth(app: Hono<{ Bindings: WorkerEnv }>): void {
  const handler = authRoute as { GET?: unknown; POST?: unknown };
  for (const method of ["GET", "POST"] as const) {
    const fn = handler[method];
    if (typeof fn !== "function") continue;
    app.on(method, "/api/auth/*", async (c) => {
      const ctx = createRequestContext(c.req.raw.headers, new URL(c.req.url));
      try {
        const response = await runWithRequestContext(ctx, () =>
          (fn as (req: Request) => Promise<Response>)(c.req.raw));
        scheduleFlush(c, ctx);
        return response;
      } catch (error) {
        console.error("[hono] auth handler failed", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    });
  }
}

// --- Metadata route serializers (same modules Next serves them from) ---

import type { MetadataRoute } from "next";

function escapeXml(value: string): string {
  return value.replace(/[&<>'"]/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "'" ? "&apos;" : "&quot;");
}

type SitemapEntry = NonNullable<MetadataRoute.Sitemap>[number];

// Mirrors Next 15's metadata-route output: one element per line, ISO lastmod,
// trailing newline.
export function serializeSitemap(entries: MetadataRoute.Sitemap): string {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  for (const entry of entries as SitemapEntry[]) {
    xml += `<url>\n<loc>${escapeXml(entry.url)}</loc>\n`;
    if (entry.lastModified) {
      const lastmod = entry.lastModified instanceof Date ? entry.lastModified.toISOString() : entry.lastModified;
      xml += `<lastmod>${escapeXml(lastmod)}</lastmod>\n`;
    }
    xml += `</url>\n`;
  }
  return xml + `</urlset>\n`;
}

type RobotsRules = NonNullable<MetadataRoute.Robots["rules"]>;
type SingleRobotsRule = Exclude<RobotsRules, Array<unknown>>;

export function serializeRobots(robots: MetadataRoute.Robots): string {
  const lines: string[] = [];
  const rules = (Array.isArray(robots.rules) ? robots.rules : robots.rules ? [robots.rules] : []) as SingleRobotsRule[];
  for (const rule of rules) {
    const agents = rule.userAgent ? (Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent]) : ["*"];
    for (const agent of agents) lines.push(`User-Agent: ${agent}`);
    const allow = rule.allow ? (Array.isArray(rule.allow) ? rule.allow : [rule.allow]) : [];
    for (const allowPath of allow) lines.push(`Allow: ${allowPath}`);
    const disallow = rule.disallow ? (Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow]) : [];
    for (const disallowPath of disallow) lines.push(`Disallow: ${disallowPath}`);
    if (rule.crawlDelay !== undefined) lines.push(`Crawl-delay: ${rule.crawlDelay}`);
  }
  if (robots.host) lines.push(`Host: ${robots.host}`);
  const body = lines.map((line) => line + "\n").join("");
  const sitemaps = robots.sitemap ? (Array.isArray(robots.sitemap) ? robots.sitemap : [robots.sitemap]) : [];
  return body + "\n" + sitemaps.map((sitemap) => `Sitemap: ${sitemap}\n`).join("");
}

