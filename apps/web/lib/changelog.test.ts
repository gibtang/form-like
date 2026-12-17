import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CHANGELOG_ENTRIES,
  formatDate,
  formatMonthLabel,
  groupByMonth,
  sortByDateDesc,
} from "./changelog";
import ChangelogPage, { metadata as changelogMetadata } from "@/app/changelog/page";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Changelog entries are for everyday users, so titles must not read like
// commit messages ("feat(web): ...", "fix: ...").
const CONVENTIONAL_COMMIT = /\b(feat|fix|chore|docs|ci|test|refactor|perf|build|style)(\(|:)/;

describe("changelog data", () => {
  it("keeps a backfilled history, newest first", () => {
    assert.ok(CHANGELOG_ENTRIES.length >= 10, "expected the backfill to stay in place");
    const sorted = sortByDateDesc(CHANGELOG_ENTRIES);
    for (let i = 0; i < CHANGELOG_ENTRIES.length; i++) {
      assert.equal(CHANGELOG_ENTRIES[i], sorted[i]);
    }
  });

  it("uses valid ISO dates and unique entries", () => {
    const seen = new Set<string>();
    for (const entry of CHANGELOG_ENTRIES) {
      assert.match(entry.date, ISO_DATE);
      assert.ok(Number.isNaN(new Date(`${entry.date}T00:00:00Z`).getTime()) === false);
      const key = `${entry.date} ${entry.title}`;
      assert.ok(!seen.has(key), `duplicate entry: ${key}`);
      seen.add(key);
    }
  });

  it("writes plain-language titles of at most 70 characters", () => {
    for (const entry of CHANGELOG_ENTRIES) {
      assert.ok(entry.title.length > 0 && entry.title.length <= 70, `title length: ${entry.title}`);
      assert.doesNotMatch(entry.title, CONVENTIONAL_COMMIT);
      assert.doesNotMatch(entry.title, /#\d+/);
      assert.ok(entry.summary.trim().length > 0);
      assert.doesNotMatch(entry.summary, CONVENTIONAL_COMMIT);
    }
  });

  it("links stay on this site with non-empty labels", () => {
    for (const entry of CHANGELOG_ENTRIES) {
      for (const link of entry.links ?? []) {
        assert.match(link.href, /^\/[\w./-]*$/, `off-site or malformed href: ${link.href}`);
        assert.ok(link.label.trim().length > 0);
      }
    }
  });
});

describe("groupByMonth", () => {
  it("returns months newest first with entries newest first inside", () => {
    const months = groupByMonth(CHANGELOG_ENTRIES);
    assert.deepEqual(months.flatMap((month) => month.entries), sortByDateDesc(CHANGELOG_ENTRIES));
    const firstMonth = months[0]!;
    assert.equal(firstMonth.label, formatMonthLabel(CHANGELOG_ENTRIES[0]!.date));
    const labels = months.map((month) => month.label);
    assert.deepEqual([...new Set(labels)], labels, "same month must share one section");
  });

  it("formats month and day labels in plain English", () => {
    assert.equal(formatMonthLabel("2026-12-14"), "December 2026");
    assert.equal(formatDate("2026-12-14"), "December 14, 2026");
  });
});

describe("changelog page", () => {
  it("renders the heading, intro, and every entry server-side", () => {
    const html = renderToStaticMarkup(createElement(ChangelogPage));
    assert.match(html, /What&#x27;s new at Form-like/);
    for (const entry of CHANGELOG_ENTRIES) {
      assert.ok(html.includes(entry.title), `missing entry: ${entry.title}`);
      assert.ok(html.includes(formatDate(entry.date)));
    }
    assert.ok(html.includes('href="/embed"'));
    assert.ok(html.includes('href="/pricing"'));
  });

  it("marks the page canonical at /changelog", () => {
    assert.deepEqual(changelogMetadata.alternates, { canonical: "/changelog" });
  });
});
