import assert from "node:assert/strict";
import { notifyNewUser } from "./telegram";

async function main(): Promise<void> {
  const calls: { url: string; body: unknown }[] = [];
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  process.env.TELEGRAM_CHAT_ID = "12345";
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return { ok: true } as Response;
  }) as typeof fetch;

  // Sends the expected URL and payload.
  assert.equal(await notifyNewUser({ email: "alice@example.com", provider: "google" }), true);
  assert.ok(calls[0], "expected one Telegram call");
  assert.equal(calls[0].url, "https://api.telegram.org/bottest-token/sendMessage");
  assert.deepEqual(calls[0].body, {
    chat_id: "12345",
    text: "🆕 Form-like new user: alice@example.com (google)",
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });

  // Test account is skipped entirely.
  calls.length = 0;
  assert.equal(await notifyNewUser({ email: "gibtang@gmail.com" }), false);
  assert.equal(calls.length, 0);

  // A Telegram failure is swallowed (never throws into the signup flow).
  globalThis.fetch = (async () => {
    throw new Error("network down");
  }) as typeof fetch;
  assert.equal(await notifyNewUser({ email: "bob@example.com" }), false);

  globalThis.fetch = originalFetch;
  console.log("telegram.new-user tests passed");
}

main();
