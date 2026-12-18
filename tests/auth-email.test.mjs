import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import handler from "../netlify/functions/auth-email.mjs";

const auth = "https://ep-email.neonauth.test.aws.neon.tech/neondb/auth";
const endpoint = "https://runtut.example.net/.netlify/functions/auth-email";
const kid = "email-test-key";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const publicJwk = { ...publicKey.export({ format: "jwk" }), kid };
const actualFetch = globalThis.fetch;

process.env.NEON_AUTH_URL = auth;
process.env.NEON_DATA_API_URL = "https://ep-email.apirest.test.aws.neon.tech/neondb/rest/v1";
process.env.RESEND_API_KEY = "fixture-key";
process.env.RUNTUT_AUTH_EMAIL_FROM = "akun@example.net";

function signedRequest(type, { id = "email-event", timestamp = Date.now(), tamper = false, expiresAt } = {}) {
  const body = JSON.stringify({
    event_id: id,
    event_type: "send.otp",
    user: { email: "uji@example.org" },
    event_data: {
      otp_type: type,
      otp_code: "012345",
      expires_at: expiresAt ?? new Date(Date.now() + 60_000).toISOString(),
    },
  });
  const header = Buffer.from(JSON.stringify({ kid, alg: "EdDSA" })).toString("base64url");
  const encoded = Buffer.from(timestamp + "." + Buffer.from(body).toString("base64url")).toString("base64url");
  const signature = sign(null, Buffer.from(header + "." + encoded), privateKey).toString("base64url");
  return new Request(endpoint, {
    method: "POST",
    headers: {
      "Neon-Better-Auth-Signature": header + ".." + signature,
      "Neon-Better-Auth-Signature-Kid": kid,
      "Neon-Better-Auth-Timestamp": timestamp,
    },
    body: tamper ? body.replace("uji@example.org", "other@example.org") : body,
  });
}

test("delivers branded verification, recovery and sign-in codes through Resend", async () => {
  const sent = [];
  globalThis.fetch = async (url, options) => {
    if (url === auth + "/.well-known/jwks.json") return Response.json({ keys: [publicJwk] });
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.headers.Authorization, "Bearer fixture-key");
    sent.push({ key: options.headers["Idempotency-Key"], ...JSON.parse(options.body) });
    return Response.json({ id: "fixture" });
  };
  try {
    for (const type of ["email-verification", "forget-password", "sign-in"]) {
      assert.equal((await handler(signedRequest(type, { id: type }))).status, 204);
    }
    assert.deepEqual(sent.map(mail => mail.subject), [
      "Verifikasi email Runtut Lebih Baik",
      "Kode reset password Runtut Lebih Baik",
      "Kode masuk Runtut Lebih Baik",
    ]);
    for (const mail of sent) {
      assert.equal(mail.from, "Runtut Lebih Baik <akun@example.net>");
      assert.deepEqual(mail.to, ["uji@example.org"]);
      assert.match(mail.html, /<html lang="id">/);
      assert.match(mail.html, /012345/);
      assert.match(mail.text, /012345/);
    }
    assert.equal((await handler(signedRequest("email-verification", { id: "email-verification" }))).status, 204);
    assert.equal(sent[3].key, sent[0].key);
    assert.equal(sent[3].html, sent[0].html);
  } finally {
    globalThis.fetch = actualFetch;
  }
});

test("rejects unauthenticated, altered, stale and unsupported messages without sending email", async () => {
  globalThis.fetch = async url => {
    assert.equal(url, auth + "/.well-known/jwks.json");
    return Response.json({ keys: [publicJwk] });
  };
  try {
    assert.equal((await handler(new Request(endpoint))).status, 405);
    assert.equal((await handler(new Request(endpoint, { method: "POST" }))).status, 401);
    assert.equal((await handler(signedRequest("sign-in", { tamper: true }))).status, 401);
    assert.equal((await handler(signedRequest("sign-in", { timestamp: Date.now() - 310_000 }))).status, 401);
    assert.equal((await handler(signedRequest("phone-number"))).status, 400);
    assert.equal((await handler(signedRequest("sign-in", { expiresAt: "2000-01-01T00:00:00Z" }))).status, 204);
  } finally {
    globalThis.fetch = actualFetch;
  }
});

test("returns an error that lets Neon retry a delivery rejected by the provider", async () => {
  globalThis.fetch = async url => url === auth + "/.well-known/jwks.json"
    ? Response.json({ keys: [publicJwk] })
    : new Response(null, { status: 429 });
  try {
    assert.equal((await handler(signedRequest("forget-password"))).status, 503);
  } finally {
    globalThis.fetch = actualFetch;
  }
});
