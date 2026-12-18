import test from "node:test";
import assert from "node:assert/strict";
import api from "../netlify/functions/runtut.mjs";
import { neonConfig, neonSessionCookie } from "../netlify/lib/neon.mjs";

const site = "https://runtut.example";
const auth = "https://ep-runtut.neonauth.c-2.us-east-1.aws.neon.tech/neondb/auth";
const data = "https://ep-runtut.apirest.c-2.us-east-1.aws.neon.tech/neondb/rest/v1";
const session = "opaque-neon-session%2B.signature";
const jwt = "jwt.payload.SIGNATURE";
const blank = { next: 1, targets: [], projects: [], sources: [], roots: [], problems: [], priorities: [] };
const appCookie = "__Host-runtut-neon";
const upstreamCookie = "__Secure-neon-auth.session_token";

function request(method, { cookie = "", origin = site, body, query = "" } = {}) {
  return new Request(site + "/api/runtut" + query, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function withNeon(mock, task) {
  const before = globalThis.fetch;
  const vars = { RUNTUT_PROVIDER: "neon", NEON_AUTH_URL: auth, NEON_DATA_API_URL: data };
  const env = Object.fromEntries(Object.keys(vars).map(key => [key, process.env[key]]));
  Object.assign(process.env, vars);
  globalThis.fetch = mock;
  try { await task(); } finally {
    globalThis.fetch = before;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("Neon config permits paired cloud endpoints only", () => {
  assert.deepEqual(neonConfig({ NEON_AUTH_URL: auth + "/", NEON_DATA_API_URL: data }), { authUrl: auth, dataUrl: data });
  for (const wrong of [data.replace("ep-runtut", "ep-other"), data.replace("neondb", "other"), data + "?key=x",
    data.replace("https:", "http:"), data.replace("neon.tech", "example.org"), data.replace("https://", "https://pic:password@")]) {
    assert.throws(() => neonConfig({ NEON_AUTH_URL: auth, NEON_DATA_API_URL: wrong }));
  }
  assert.throws(() => neonConfig({ NEON_AUTH_URL: auth + "#token", NEON_DATA_API_URL: data }));
  assert.equal(neonSessionCookie(new Headers({ "Set-Cookie": "other=abc; Secure" })), "");
});

test("members can update personal fields without changing workspace roles", async () => {
  let row = { user_id: "pic", role: "viewer", display_name: "", job_title: "", directorate: "" };
  const query = "?view=profile";
  const cookie = appCookie + "=" + session;
  await withNeon((url, options) => {
    if (url === auth + "/get-session") return Response.json({}, { headers: { "set-auth-jwt": jwt } });
    assert.match(url, /select=user_id,role,/);
    if (options.method === "PATCH") {
      assert.equal(new URL(url).searchParams.get("user_id"), "eq.pic");
      assert.deepEqual(JSON.parse(options.body), { display_name: "Nama Uji", job_title: "PIC", directorate: "Mutu" });
      row = { ...row, ...JSON.parse(options.body) };
    }
    return Response.json([row]);
  }, async () => {
    assert.equal((await api(request("GET", { query }))).status, 401);
    const read = await api(request("GET", { query, cookie }));
    assert.deepEqual(await read.json(), { profile: { display_name: "", job_title: "", directorate: "" } });
    const saved = await api(request("PUT", { query, cookie, body: {
      display_name: " Nama Uji ", job_title: "PIC", directorate: "Mutu", role: "editor", user_id: "other",
    } }));
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), { profile: { display_name: "Nama Uji", job_title: "PIC", directorate: "Mutu" } });
  });
});

test("Neon verifies OTP, forwards only the genuine session cookie, and keeps both tokens out of JSON", async () => {
  let role = null;
  let authCalls = 0;
  let logout = false;
  await withNeon((url, options) => {
    if (url.startsWith(auth)) {
      authCalls++;
      assert.equal(options.headers.Origin, site);
      assert.equal(options.redirect, "error");
      switch (url.slice(auth.length)) {
        case "/email-otp/send-verification-otp":
          assert.deepEqual(JSON.parse(options.body), { email: "pic@example.org", type: "sign-in" });
          return Response.json({ success: true });
        case "/sign-in/email-otp": {
          assert.deepEqual(JSON.parse(options.body), { email: "pic@example.org", otp: "123456" });
          const headers = new Headers();
          headers.append("Set-Cookie", "neon-auth.other=IGNORE; Secure");
          headers.append("Set-Cookie", upstreamCookie + "=" + session + "; HttpOnly; Secure");
          return Response.json({ token: "neon-provider-token" }, { headers });
        }
        case "/get-session":
          assert.equal(options.headers.Cookie, upstreamCookie + "=" + session);
          return Response.json({ user: { id: "pic" } }, { headers: { "set-auth-jwt": jwt } });
        case "/sign-out":
          assert.equal(options.headers.Cookie, upstreamCookie + "=" + session);
          assert.equal(options.method, "POST");
          logout = true;
          return Response.json({ success: true });
      }
    }
    assert.equal(url, data + "/runtut_members?select=role&limit=1");
    assert.equal(options.headers.Authorization, "Bearer " + jwt);
    assert.equal(options.headers.apikey, undefined);
    assert.equal(options.headers.Cookie, undefined);
    return Response.json(role ? [{ role }] : []);
  }, async () => {
    const send = await api(request("POST", { body: { action: "send-code", email: "pic@example.org" } }));
    assert.equal(send.status, 200);
    const verify = () => api(request("POST", { body: { action: "verify-code", email: "pic@example.org", code: "123456" } }));
    const unlisted = await verify();
    assert.equal(unlisted.status, 403);
    assert.equal(unlisted.headers.get("set-cookie"), null);
    role = "editor";
    const loggedIn = await verify();
    assert.equal(loggedIn.status, 200);
    assert.equal(loggedIn.headers.get("cache-control"), "no-store");
    assert.equal(loggedIn.headers.get("set-cookie"),
      appCookie + "=" + session + "; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=Strict");
    assert.deepEqual(await loggedIn.json(), { ok: true });
    assert.equal(authCalls, 5);
    assert.match((await api(request("DELETE", { cookie: appCookie + "=" + session }))).headers.get("set-cookie"), /Max-Age=0/);
    assert.ok(logout);
  });
});

test("Neon refreshes the access token per request and honors current role, revocation and revision", async () => {
  let role = "viewer";
  let activeSession = true;
  let revision = 0;
  let tokenCalls = 0;
  await withNeon((url, options) => {
    if (url === auth + "/get-session") {
      tokenCalls++;
      return Response.json(activeSession ? { user: { id: "pic" } } : null,
        { headers: activeSession ? { "set-auth-jwt": jwt } : {} });
    }
    assert.equal(options.headers.Authorization, "Bearer " + jwt);
    assert.equal(options.redirect, "error");
    if (url.includes("runtut_members")) return Response.json(role ? [{ role }] : []);
    assert.ok(url.startsWith(data + "/runtut_workspace?"));
    if (options.method === "PATCH") {
      assert.equal(role, "editor");
      assert.deepEqual(JSON.parse(options.body), { state: blank });
      if (new URL(url).searchParams.get("revision") !== "eq." + revision) return Response.json([]);
      revision++;
    }
    return Response.json([{ state: blank, revision }]);
  }, async () => {
    const cookie = appCookie + "=" + session;
    const get = () => api(request("GET", { cookie }));
    const put = () => api(request("PUT", { cookie, body: { data: blank, revision: 0 } }));
    assert.equal((await api(request("GET", { cookie: "__Host-runtut=" + jwt }))).status, 401);
    assert.equal((await api(request("PUT", { cookie, origin: "https://elsewhere.example", body: {} }))).status, 403);
    assert.equal(tokenCalls, 0);
    assert.deepEqual(await (await get()).json(), { data: blank, revision: 0, role: "viewer", loginMethod: "password" });
    assert.equal((await put()).status, 403);
    role = "editor";
    assert.equal((await put()).status, 200);
    assert.equal((await put()).status, 409);
    role = null;
    assert.equal((await get()).status, 403);
    activeSession = false;
    assert.equal((await get()).status, 401);
    assert.equal(tokenCalls, 6);
  });
});

test("Neon signs in with a password and only uses a code for password recovery", async () => {
  const email = "pic@example.org";
  const password = "example-password";
  const code = "123456";
  let member = false;
  await withNeon((url, options) => {
    if (url === auth + "/sign-up/email") {
      assert.deepEqual(JSON.parse(options.body), { email, password, name: "Pengguna Runtut", callbackURL: site + "/" });
      return Response.json({ token: null }, {
        headers: { "Set-Cookie": upstreamCookie + "=" + session },
      });
    }
    if (url === auth + "/email-otp/verify-email") {
      assert.deepEqual(JSON.parse(options.body), { email, otp: code });
      return Response.json({ status: true }, { headers: { "Set-Cookie": upstreamCookie + "=" + session } });
    }
    if (url === auth + "/email-otp/request-password-reset") {
      assert.deepEqual(JSON.parse(options.body), { email });
      return Response.json({ success: true });
    }
    if (url === auth + "/email-otp/reset-password") {
      assert.deepEqual(JSON.parse(options.body), { email, password, otp: code });
      return Response.json({ success: true });
    }
    if (url === auth + "/sign-in/email") {
      const input = JSON.parse(options.body);
      assert.deepEqual(input, { email, password: input.password, rememberMe: false });
      return input.password === password
        ? Response.json({}, { headers: { "Set-Cookie": upstreamCookie + "=" + session } })
        : Response.json({}, { status: 401 });
    }
    if (url === auth + "/get-session") {
      return Response.json({}, { headers: { "set-auth-jwt": jwt } });
    }
    assert.equal(url, data + "/runtut_members?select=role&limit=1");
    return Response.json(member ? [{ role: "editor" }] : []);
  }, async () => {
    const post = (action, fields = {}) => api(request("POST", { body: { action, email, ...fields } }));
    assert.equal((await (await api(request("GET"))).json()).loginMethod, "password");
    assert.equal((await post("sign-up", { password: "short" })).status, 400);
    const registration = await post("sign-up", { password });
    assert.deepEqual(await registration.json(), { ok: true, verifyEmail: true });
    assert.equal(registration.headers.get("set-cookie"), null);
    const verification = await post("verify-signup-code", { code });
    assert.equal(verification.status, 200);
    assert.equal(verification.headers.get("set-cookie"), null);
    assert.equal((await post("send-reset-code")).status, 200);
    assert.equal((await post("reset-password", { password, code })).headers.get("set-cookie"), null);
    assert.equal((await post("password-login", { password: "incorrect" })).status, 401);
    const nonMember = await post("password-login", { password });
    assert.equal(nonMember.status, 403);
    assert.equal(nonMember.headers.get("set-cookie"), null);
    member = true;
    const loggedIn = await post("password-login", { password });
    assert.equal(loggedIn.status, 200);
    assert.match(loggedIn.headers.get("set-cookie"), /HttpOnly; SameSite=Strict$/);
    assert.deepEqual(await loggedIn.json(), { ok: true });
  });
});

test("invalid provider configuration never falls back or sends credentials", async () => {
  await withNeon(() => { throw new Error("unexpected fetch"); }, async () => {
    process.env.NEON_DATA_API_URL = data.replace("neondb", "other");
    assert.equal((await api(request("GET", { cookie: appCookie + "=" + session }))).status, 503);
    process.env.RUNTUT_PROVIDER = "typo";
    assert.equal((await api(request("GET"))).status, 503);
  });
});

test("organization login scopes the cookie and blocks a stale-tab write", async () => {
  const org = "a1234567-1234-1234-1234-123456789012";
  const other = "b1234567-1234-1234-1234-123456789012";
  const membership = { organization: { id: org, role: "viewer", pic: false, name: "Org A" }, superadmin: false };
  let wrote = false;
  process.env.RUNTUT_ORGANIZATIONS = "true";
  try {
    await withNeon(async (url, opts) => {
      if (url === auth + "/sign-in/email") return Response.json({}, { headers: { "Set-Cookie": upstreamCookie + "=" + session } });
      if (url === auth + "/get-session") return Response.json({}, { headers: { "set-auth-jwt": jwt } });
      assert.equal(opts.headers.Authorization, "Bearer " + jwt);
      if (url.endsWith("/rpc/runtut_org_enter")) {
        return Response.json(JSON.parse(opts.body).code === "042691" ? membership : { error: "code" });
      }
      if (url.endsWith("/rpc/runtut_org_session")) {
        return Response.json(JSON.parse(opts.body).org === org ? membership : { organization: null, superadmin: false });
      }
      if (opts.method === "PATCH") wrote = true;
      assert.match(url, new RegExp("runtut_org_workspace\\?organization_id=eq\\." + org));
      return Response.json([{ state: blank, revision: 0 }]);
    }, async () => {
      const login = organizationCode => api(request("POST", { body: {
        action: "password-login", email: "member@example.org", password: "test-password", organizationCode,
      } }));
      assert.equal((await login("999999")).status, 403);
      const accepted = await login("042691");
      assert.equal(accepted.status, 200);
      assert.ok(accepted.headers.getSetCookie().some(value => value.startsWith("__Host-runtut-org=" + org)));
      const cookies = appCookie + "=" + session + "; __Host-runtut-org=" + org;
      assert.equal((await api(request("GET", { cookie: cookies }))).status, 200);
      assert.equal((await api(request("GET", { cookie: cookies.replace(org, other) }))).status, 403);
      assert.equal((await api(request("GET", { cookie: cookies, query: "?view=organization" }))).status, 403);
      assert.equal((await api(request("PUT", { cookie: cookies, query: "?view=superadmin", body: {} }))).status, 409);
      const put = request("PUT", { cookie: cookies, body: { data: blank, revision: 0 } });
      put.headers.set("X-Runtut-Organization", other);
      assert.equal((await api(put)).status, 409);
      put.headers.set("X-Runtut-Organization", org);
      assert.equal((await api(put)).status, 403);
      assert.equal(wrote, false);
    });
  } finally {
    delete process.env.RUNTUT_ORGANIZATIONS;
  }
});
