/**
 * SESv2 SendEmail over plain fetch with AWS SigV4 signing. The AWS SDK v3 is
 * unusable on workerd — its default middleware chain reaches fs.readFile via
 * unenv and throws — so requests are signed with WebCrypto, which workerd and
 * Node >= 20 both provide (issue #46).
 */

const enc = new TextEncoder();

function hex(buf: Uint8Array): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(data: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(data))));
}
async function hmac(key: Uint8Array, data: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new Uint8Array(key);
  const k = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

export async function sendSesEmail(input: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const region = process.env.SES_REGION ?? "eu-north-1";
  const accessKeyId = process.env.SES_ACCESS_KEY_ID ?? "";
  const secretAccessKey = process.env.SES_SECRET_ACCESS_KEY ?? "";
  if (!accessKeyId || !secretAccessKey) return { ok: false, error: "SES credentials not configured" };

  const host = `email.${region}.amazonaws.com`;
  const path = "/v2/email/outbound-emails";
  const payload = JSON.stringify({
    FromEmailAddress: input.from,
    Destination: { ToAddresses: [input.to] },
    Content: {
      Simple: {
        Subject: { Data: input.subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: input.html, Charset: "UTF-8" },
          Text: { Data: input.text, Charset: "UTF-8" },
        },
      },
    },
  });

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(payload);
  const canonicalHeaders = `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-date";
  const canonicalRequest = `POST\n${path}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${dateStamp}/${region}/ses/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256Hex(canonicalRequest)}`;

  let key = await hmac(enc.encode(`AWS4${secretAccessKey}`), dateStamp);
  key = await hmac(key, region);
  key = await hmac(key, "ses");
  key = await hmac(key, "aws4_request");
  const signature = hex(await hmac(key, stringToSign));

  const res = await fetch(`https://${host}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-amz-date": amzDate,
      authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: payload,
  });
  if (!res.ok) return { ok: false, error: `SES ${res.status}: ${(await res.text()).slice(0, 300)}` };
  return { ok: true };
}
