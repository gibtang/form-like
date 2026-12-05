import "server-only";

/**
 * Shared Telegram sink: the error pager (lib/error-notify.ts) and feature
 * notifications (new-submission ping). Never throws; callers decide whether
 * a failure may be swallowed (feature pings) or needs its own fallback.
 * No-op without TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, or when
 * TELEGRAM_ALERTS=off.
 */
const SEND_TIMEOUT_MS = 2_500;

export async function sendTelegramMessage(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId || process.env.TELEGRAM_ALERTS === "off") return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface NewSubmissionPing {
  formTitle: string;
  formId: string;
  /** Dashboard page listing this form's submissions. */
  detailUrl: string;
}

/** Feature notification: one message to the ops chat per recorded submission. */
export async function notifyNewSubmission(ping: NewSubmissionPing): Promise<boolean> {
  const title = escapeHtml(ping.formTitle?.trim() || "Untitled form");
  const text = `📥 New submission — ${title}\n${ping.detailUrl}`;
  return sendTelegramMessage(text);
}

const SKIPPED_USER_EMAILS: Record<string, true> = { "gibtang@gmail.com": true };

export interface NewUserPing {
  email: string;
  /** e.g. "credentials" or "google"; omitted when unknown. */
  provider?: string;
}

/** Feature notification: one ops-chat message per newly created account. */
export async function notifyNewUser(ping: NewUserPing): Promise<boolean> {
  if (SKIPPED_USER_EMAILS[ping.email.toLowerCase()]) return false;
  const provider = ping.provider ? ` (${escapeHtml(ping.provider)})` : "";
  const text = `🆕 Form-like new user: ${escapeHtml(ping.email)}${provider}`;
  return sendTelegramMessage(text);
}
