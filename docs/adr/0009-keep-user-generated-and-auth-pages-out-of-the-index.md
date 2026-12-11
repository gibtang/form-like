---
status: accepted
---

# Keep user-generated and auth pages out of the search index

The public form link `/f/[formId]` is a thin, per-customer user-generated page. Indexing it adds little search value and lets stale closed forms linger in results indefinitely, since a closed form keeps serving 200. The `(auth)` routes (`/login`, `/signup`, `/forgot-password`, `/reset-password`) are utility pages with no search intent, and `/claim` is a per-form management step reached with a query parameter.

Decided 2026-12-11 (issue #55): `/f/*`, the auth routes, and `/claim` serve `robots: noindex, follow` in their page metadata. `/f/*` stays allowed in `robots.ts` because a robots.txt disallow would prevent crawlers from reading the noindex tag and already-indexed form URLs could never leave the index. Closed forms serve the closed message under the same metadata, so they drop out of the index too. Every indexable page (home, `/create`, `/pricing`, the four SEO landing pages, `/terms`, `/privacy`) emits a self-referencing canonical URL plus basic Open Graph and Twitter tags via `lib/seo.ts`, and `sitemap.ts` carries hand-maintained last-modified dates that match real content changes instead of per-request timestamps.
