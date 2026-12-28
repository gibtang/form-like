import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createHonoApp, serializeRobots, serializeSitemap, type WorkerEnv } from "@/worker/app";
import HomePage, { metadata as homeMetadata } from "@/app/page";
import PricingPage, { metadata as pricingMetadata } from "@/app/pricing/page";
import PrivacyPage, { metadata as privacyMetadata } from "@/app/privacy/page";
import TermsPage, { metadata as termsMetadata } from "@/app/terms/page";
import ChangelogPage, { metadata as changelogMetadata } from "@/app/changelog/page";
import TemplatesPage, { metadata as templatesMetadata } from "@/app/templates/page";
import TemplateDetailPage, { generateMetadata as templateDetailMetadata } from "@/app/templates/[id]/page";
import HtmlFormToEmailPage, { metadata as htmlFormToEmailMetadata } from "@/app/html-form-to-email/page";
import FormBackendPage, { metadata as formBackendMetadata } from "@/app/form-backend-for-static-sites/page";
import FormspreeAlternativePage, { metadata as formspreeAlternativeMetadata } from "@/app/formspree-alternative/page";
import Web3FormsAlternativePage, { metadata as web3formsAlternativeMetadata } from "@/app/web3forms-alternative/page";
import SchemaConverterPage, { metadata as schemaConverterMetadata } from "@/app/tools/schema-converter/page";
import EndpointTesterPage, { metadata as endpointTesterMetadata } from "@/app/tools/endpoint-tester/page";
import WcagCheckerPage, { metadata as wcagCheckerMetadata } from "@/app/tools/wcag-checker/page";
import PricingCalculatorPage, { metadata as pricingCalculatorMetadata } from "@/app/tools/pricing-calculator/page";
import DeliverabilityCheckerPage, { metadata as deliverabilityCheckerMetadata } from "@/app/tools/deliverability-checker/page";
import MigrationConverterPage, { metadata as migrationConverterMetadata } from "@/app/tools/migration-converter/page";
import SdkPage, { metadata as sdkMetadata } from "@/app/sdk/page";
import EmbedIndexPage, { metadata as embedIndexMetadata } from "@/app/embed/page";
import { FORM_TEMPLATES } from "@/lib/templates";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

// Page parity: the worker renders the SAME page components and metadata
// exports the Next app serves; each route asserts status, content type, the
// resolved head (title/description/canonical/robots) and that the page's own
// markup appears verbatim in the served HTML.

Object.assign(globalThis, { React });

process.env.BASE_URL = "https://form-like.com";

const app = createHonoApp({} as WorkerEnv);

type MetadataShape = {
  title?: string | { absolute?: string; default?: string } | null;
  description?: string | null;
  alternates?: { canonical?: unknown } | null;
  robots?: { index?: unknown; follow?: unknown } | string | false | null;
};

const BASE = "https://form-like.com";

function absoluteTitle(meta: MetadataShape): string {
  const title = meta.title ?? undefined;
  const raw = typeof title === "string" ? title : (title?.absolute ?? title?.default ?? "Form-like — good forms start with a prompt");
  // Root layout applies the "%s — Form-like" template to non-default titles.
  return raw === "Form-like — good forms start with a prompt" ? raw : `${raw} — Form-like`;
}

function canonicalOf(meta: MetadataShape): string | null {
  const canonical = meta.alternates?.canonical;
  return typeof canonical === "string" ? new URL(canonical, BASE).toString() : null;
}

function robotsOf(meta: MetadataShape): string | null {
  const robotsRaw = meta.robots;
  if (robotsRaw === undefined || robotsRaw === null) return null;
  if (typeof robotsRaw === "string") return robotsRaw;
  if (robotsRaw === false) return "noindex, nofollow";
  const index = robotsRaw.index === undefined || robotsRaw.index === true;
  const follow = robotsRaw.follow === undefined || robotsRaw.follow === true;
  return `${index ? "index" : "noindex"}, ${follow ? "follow" : "nofollow"}`;
}

function expectHead(htmlBody: string, meta: MetadataShape): void {
  const escapedTitle = absoluteTitle(meta).replace(/&/g, "&amp;");
  expect(htmlBody).toContain(`<title>${escapedTitle}</title>`);
  if (meta.description) expect(htmlBody).toContain(`<meta name="description" content="${meta.description}"/>`);
  const canonical = canonicalOf(meta);
  if (canonical) expect(htmlBody).toContain(`<link rel="canonical" href="${canonical}"/>`);
  const robotsValue = robotsOf(meta);
  if (robotsValue) expect(htmlBody).toContain(`<meta name="robots" content="${robotsValue}"/>`);
}

async function expectPage(path: string, page: React.ReactNode, meta?: MetadataShape): Promise<string> {
  const res = await app.request(path);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/html");
  const body = await res.text();
  const markup = renderToStaticMarkup(page);
  expect(body).toContain(markup);
  expect(body).toContain('<meta name="google-adsense-account" content="ca-pub-9773957850101611"/>');
  if (meta) expectHead(body, meta);
  expect(body).toContain('<link rel="stylesheet" href="/globals.css"/>');
  return body;
}

describe("static page parity", () => {
  it("301s www to the apex host (issue #97)", async () => {
    const res = await app.request("https://www.form-like.com/formspree-alternative?x=1", {
      headers: { host: "www.form-like.com" },
    });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://form-like.com/formspree-alternative?x=1");
  });

  it("serves the hub with its metadata", async () => {
    await expectPage("/", <HomePage />, homeMetadata as MetadataShape);
  });

  it("serves /pricing", async () => {
    await expectPage("/pricing", <PricingPage />, pricingMetadata as MetadataShape);
  });

  it("serves /privacy", async () => {
    await expectPage("/privacy", <PrivacyPage />, privacyMetadata as MetadataShape);
  });

  it("serves /terms", async () => {
    await expectPage("/terms", <TermsPage />, termsMetadata as MetadataShape);
  });

  it("serves /changelog", async () => {
    await expectPage("/changelog", <ChangelogPage />, changelogMetadata as MetadataShape);
  });

  it("serves the template gallery and every template page", async () => {
    await expectPage("/templates", <TemplatesPage />, templatesMetadata as MetadataShape);
    for (const template of FORM_TEMPLATES) {
      const meta = await templateDetailMetadata({ params: Promise.resolve({ id: template.id }) } as never);
      // The route module is an async component; resolve it like the worker
      // does before the static render comparison.
      const tree = await TemplateDetailPage({ params: Promise.resolve({ id: template.id }) } as never);
      await expectPage(`/templates/${template.id}`, tree, meta as MetadataShape);
    }
  });

  it("serves /sdk and /embed with their metadata", async () => {
    await expectPage("/sdk", <SdkPage />, sdkMetadata as MetadataShape);
    await expectPage("/embed", <EmbedIndexPage />, embedIndexMetadata as MetadataShape);
  });

  it("serves the SEO guide pages", async () => {
    await expectPage("/html-form-to-email", <HtmlFormToEmailPage />, htmlFormToEmailMetadata as MetadataShape);
    await expectPage("/form-backend-for-static-sites", <FormBackendPage />, formBackendMetadata as MetadataShape);
    await expectPage("/formspree-alternative", <FormspreeAlternativePage />, formspreeAlternativeMetadata as MetadataShape);
    await expectPage("/web3forms-alternative", <Web3FormsAlternativePage />, web3formsAlternativeMetadata as MetadataShape);
  });

  it("serves and hydrates the Dec-23+ tool pages (#87/#88/#89)", async () => {
    const cases = [
      ["/tools/pricing-calculator", <PricingCalculatorPage />, "pricing-calculator", pricingCalculatorMetadata],
      ["/tools/deliverability-checker", <DeliverabilityCheckerPage />, "deliverability-checker", deliverabilityCheckerMetadata],
      ["/tools/migration-converter", <MigrationConverterPage />, "migration-converter", migrationConverterMetadata],
    ] as const;
    for (const [path, tree, pageName, meta] of cases) {
      const body = await expectPage(path, tree, meta as MetadataShape);
      expect(body).toContain(`/hono/tools.js`);
      expect(body).toContain(`&quot;page&quot;:&quot;${pageName}&quot;`);
    }
  });

  it("serves the tool pages", async () => {
    // schema-converter is an async route module that reads the request scope
    // (auth session, origin); resolve it inside a request context like the
    // worker middleware does.
    const { createRequestContext, runWithRequestContext } = await import("@/worker/request-context");
    const ctx = createRequestContext(new Headers(), new URL("https://form-like.com/tools/schema-converter"));
    const schemaTree = await runWithRequestContext(ctx, () => SchemaConverterPage());
    await expectPage("/tools/schema-converter", schemaTree, schemaConverterMetadata as MetadataShape);
    await expectPage("/tools/endpoint-tester", <EndpointTesterPage />, endpointTesterMetadata as MetadataShape);
    await expectPage("/tools/wcag-checker", <WcagCheckerPage />, wcagCheckerMetadata as MetadataShape);
  });
});

describe("middleware parity", () => {
  it("301s production-host http requests to https (issue #77)", async () => {
    // workerd always carries Host; mirror it here (Hono's app.request
    // resolves the URL against localhost otherwise).
    const res = await app.request("http://form-like.com/pricing", {
      headers: { host: "form-like.com", "x-forwarded-proto": "http" },
    });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://form-like.com/pricing");
  });

  it("308s trailing slashes to the stripped path", async () => {
    const res = await app.request(`${BASE}/pricing/`);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(`${BASE}/pricing`);
  });

  it("404s unknown routes with no-store", async () => {
    const res = await app.request(`${BASE}/nope`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.text()).toContain("This page could not be found");
  });

  it("redirects anonymous dashboard visits to /login (auth middleware)", async () => {
    const res = await app.request(`${BASE}/dashboard`);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/^https:\/\/form-like\.com\/login\?callbackUrl=/);
  });

  it("sets the embed frame-ancestors CSP on embed routes (issue #53)", async () => {
    const res = await app.request(`${BASE}/embed`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe("frame-ancestors *");
    expect(res.headers.get("x-frame-options")).toBe("ALLOWALL");
  });
});

describe("metadata routes", () => {
  it("serves the exact AdSense seller authorization record", async () => {
    const res = await app.request(`${BASE}/ads.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe("google.com, pub-9773957850101611, DIRECT, f08c47fec0942fa0\n");
  });

  it("serves robots.txt from the same MetadataRoute data", async () => {
    const res = await app.request(`${BASE}/robots.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe(serializeRobots(robots()));
    const robotsRes = await app.request(`${BASE}/robots.txt`);
    expect(await robotsRes.text()).toContain(`Sitemap: ${BASE}/sitemap.xml`);
  });

  it("serves sitemap.xml with every Next route entry", async () => {
    const res = await app.request(`${BASE}/sitemap.xml`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/xml");
    const body = await res.text();
    expect(body).toBe(serializeSitemap(await sitemap()));
    expect(body).toContain("<loc>https://form-like.com/ads.txt</loc>");
  });

  it("serves llms.txt", async () => {
    const res = await app.request(`${BASE}/llms.txt`);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("# Form-like");
    expect(body).toContain("[AdSense seller authorization](https://form-like.com/ads.txt)");
  });

  it("serves llms-full.txt", async () => {
    const res = await app.request(`${BASE}/llms-full.txt`);
    expect(res.status).toBe(200);
    expect((await res.text()).length).toBeGreaterThan(1000);
  });
});
