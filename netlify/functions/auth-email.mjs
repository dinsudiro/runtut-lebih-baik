import { createPublicKey, verify } from "node:crypto";
import { neonConfig } from "../lib/neon.mjs";

const maxBodyBytes = 16_384;
const signatureAgeMs = 5 * 60_000;
const eventIdPattern = /^[\w-]{1,128}$/;
const emailPattern = /^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/;
const base64urlPattern = /^[A-Za-z0-9_-]+$/;
const copy = new Map([
  ["email-verification", {
    subject: "Verifikasi email Runtut Lebih Baik",
    title: "Verifikasi email kamu",
    instruction: "Masukkan kode ini di Runtut Lebih Baik untuk menyelesaikan pendaftaran akun.",
  }],
  ["forget-password", {
    subject: "Kode reset password Runtut Lebih Baik",
    title: "Atur ulang password kamu",
    instruction: "Masukkan kode ini di Runtut Lebih Baik untuk membuat password baru.",
  }],
  ["sign-in", {
    subject: "Kode masuk Runtut Lebih Baik",
    title: "Masuk ke ruang kerja kamu",
    instruction: "Masukkan kode ini di Runtut Lebih Baik untuk melanjutkan masuk.",
  }],
]);

let cachedKeys;

function response(status) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request) {
  if (!request.body || Number(request.headers.get("content-length")) > maxBodyBytes) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, bytes);
  } finally {
    reader.releaseLock();
  }
}

function signatureHeaders(headers) {
  // Keep legacy and current headers separate when Neon sends both.
  const prefix = headers.has("neon-better-auth-signature") ? "neon-better-auth-" : "x-neon-";
  const signature = headers.get(prefix + "signature") ?? "";
  const kid = headers.get(prefix + "signature-kid") ?? "";
  const timestamp = headers.get(prefix + "timestamp") ?? "";
  const sections = signature.split(".");
  if (sections.length !== 3 || sections[1] !== "" || sections[0].length > 512 ||
      !base64urlPattern.test(sections[0]) || !/^[A-Za-z0-9_-]{86}$/.test(sections[2]) ||
      !eventIdPattern.test(kid) || !/^\d{13}$/.test(timestamp) ||
      Math.abs(Date.now() - Number(timestamp)) > signatureAgeMs) return null;

  const [encodedHeader, , encodedSignature] = sections;
  try {
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
    // Only the documented EdDSA detached-JWS format is accepted.
    if (header?.alg !== "EdDSA" || (header.kid !== undefined && header.kid !== kid) ||
        header.b64 === false || header.crit !== undefined) return null;
  } catch {
    return null;
  }
  return { kid, timestamp, encodedHeader, encodedSignature };
}

async function signingKey(authUrl, kid) {
  const url = authUrl + "/.well-known/jwks.json";
  if (cachedKeys?.url !== url || cachedKeys.expires <= Date.now()) {
    // A short TTL bounds refreshes for unknown kids and picks up key rotations.
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(2_500) });
    if (!res.ok) throw new Error("Neon public keys unavailable");
    const { keys } = await res.json();
    if (!Array.isArray(keys)) throw new Error("Invalid Neon public keys");
    cachedKeys = { url, keys, expires: Date.now() + 30_000 };
  }
  return cachedKeys.keys.find(key => key.kid === kid && key.kty === "OKP" && key.crv === "Ed25519");
}

function renderEmail(template, code) {
  const note = "Jangan bagikan kode ini kepada siapa pun. Jika kamu tidak meminta kode ini, abaikan email ini.";
  return {
    subject: template.subject,
    text: `Runtut Lebih Baik\n\n${template.title}\n${template.instruction}\n\nKode kamu\n${code}\n\n${note}`,
    html: `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f6f1ff;color:#272039;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f1ff"><tr>
<td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #ded1f0;border-radius:18px">
<tr><td style="padding:24px 26px 0;color:#553187;font-size:15px;font-weight:700">Runtut Lebih Baik</td></tr>
<tr><td style="padding:16px 26px 28px">
<h1 style="margin:0;color:#272039;font-size:27px;line-height:1.25">${template.title}</h1>
<p style="margin:12px 0 22px;font-size:16px;line-height:1.55">${template.instruction}</p>
<p style="margin:0;padding:18px 10px;background:#eee5fb;border-radius:12px;text-align:center;color:#442472;font-size:31px;line-height:1.25;letter-spacing:5px;font-family:monospace;font-weight:700"><span dir="ltr">${code}</span></p>
<p style="margin:20px 0 0;color:#554b65;font-size:14px;line-height:1.6">${note}</p>
</td></tr></table></td></tr></table></body></html>`,
  };
}

export default async function handler(request) {
  if (request.method !== "POST") return response(405);
  const headers = signatureHeaders(request.headers);
  if (!headers) return response(401);

  try {
    const sender = process.env.RUNTUT_AUTH_EMAIL_FROM?.trim();
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!sender || !emailPattern.test(sender) || !apiKey) return response(503);
    const body = await readBody(request);
    if (!body) return response(413);

    const { authUrl } = neonConfig(process.env);
    const jwk = await signingKey(authUrl, headers.kid);
    if (!jwk) return response(401);
    const signingPayload = Buffer.from(headers.timestamp + "." + body.toString("base64url")).toString("base64url");
    const signed = Buffer.from(headers.encodedHeader + "." + signingPayload);
    if (!verify(null, signed, createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(headers.encodedSignature, "base64url"))) return response(401);

    let event;
    try { event = JSON.parse(body.toString("utf8")); } catch { return response(400); }
    const id = event?.event_id;
    const recipient = event?.user?.email;
    const { otp_type: type, otp_code: code, delivery_preference: channel, expires_at: expiresAt } =
      event?.event_data ?? {};
    const template = copy.get(type);

    if (event?.event_type !== "send.otp" || (channel && channel !== "email") || !template ||
        typeof id !== "string" || !eventIdPattern.test(id) || typeof recipient !== "string" ||
        !emailPattern.test(recipient) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
      return response(400);
    }
    if (typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt))) return response(400);
    if (Date.parse(expiresAt) <= Date.now()) return response(204);

    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4_000),
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "runtut-auth/" + id,
      },
      body: JSON.stringify({
        from: "Runtut Lebih Baik <" + sender + ">",
        to: [recipient],
        ...renderEmail(template, code),
      }),
    });
    return response(sent.ok ? 204 : 503);
  } catch {
    return response(503);
  }
}
