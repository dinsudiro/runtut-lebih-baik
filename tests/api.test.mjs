import test from "node:test";
import assert from "node:assert/strict";
import api from "../netlify/functions/runtut.mjs";

const origin = "https://runtut-test.example";
const jwt = "test.header.signature";
const blank = { next: 1, targets: [], projects: [], sources: [], roots: [], problems: [], priorities: [] };
process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_only_for_test";

function request(method, { token = jwt, body, requestOrigin = origin } = {}) {
  return new Request(origin + "/api/runtut", {
    method,
    headers: {
      ...(token ? { Cookie: "__Host-runtut=" + token } : {}),
      ...(method !== "GET" ? { Origin: requestOrigin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function withUpstream(mock, task) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mock;
  try { await task(); } finally { globalThis.fetch = originalFetch; }
}

test("unauthenticated, cross-origin and forbidden methods never forward", async () => {
  await withUpstream(() => { throw Error("unexpected call"); }, async () => {
    assert.equal((await api(request("GET", { token: "" }))).status, 401);
    assert.equal((await api(request("PUT", { requestOrigin: "https://other.example", body: {} }))).status, 403);
    assert.equal((await api(request("OPTIONS"))).status, 405);
  });
});

test("reader can read but cannot write; non-member cannot read", async () => {
  let role = "viewer";
  await withUpstream((url, options) => {
    assert.equal(options.headers.Authorization, "Bearer " + jwt);
    if (url.includes("runtut_members")) return Response.json(role ? [{ role }] : []);
    assert.equal(options.method, undefined);
    return Response.json([{ state: blank, revision: 1 }]);
  }, async () => {
    assert.equal((await api(request("GET"))).status, 200);
    assert.equal((await api(request("PUT", { body: { data: blank, revision: 1 } }))).status, 403);
    role = null;
    assert.equal((await api(request("GET"))).status, 403);
  });
});

test("compare-and-swap applies one editor update then rejects a stale revision", async () => {
  let revision = 0;
  await withUpstream((url, options) => {
    if (url.includes("runtut_members")) return Response.json([{ role: "editor" }]);
    const guard = new URL(url).searchParams.get("revision");
    assert.equal(options.method, "PATCH");
    assert.deepEqual(JSON.parse(options.body), { state: blank });
    if (guard !== "eq." + revision) return Response.json([]);
    revision++;
    return Response.json([{ state: blank, revision }]);
  }, async () => {
    const inputs = { body: { data: blank, revision: 0 } };
    const written = await api(request("PUT", inputs));
    assert.equal(written.status, 200);
    assert.equal((await written.json()).revision, 1);
    assert.equal((await api(request("PUT", inputs))).status, 409);
    assert.equal((await api(request("PUT", { body: { data: {}, revision: 0 } }))).status, 400);
    assert.equal((await api(request("PUT", { body: { data: { ...blank, padding: "x".repeat(760000) }, revision: 0 } }))).status, 400);
  });
});

test("target list omits analysis and log detail and full read still returns them", async () => {
  const state = {
    ...blank,
    targets: [{ id: "target", title: "Volume", project: "cycle" }],
    roots: [{ id: "root", targetId: "target", note: "x".repeat(36_000) }],
    projects: [{
      id: "cycle", stage: "study",
      archives: [{ number: 1, result: 4, summary: "Historical detail" }],
      updates: [
        { metric: "outcome", value: 7, status: "Tercatat", note: "Full note" },
        { metric: "outcome", value: 6, status: "Digantikan" },
        { metric: "idea", value: 3, status: "Tercatat" },
      ],
    }],
  };
  await withUpstream(url => Response.json(url.includes("runtut_members")
    ? [{ role: "viewer" }]
    : [{ state, revision: 2 }]), async () => {
    const list = await api(new Request(origin + "/api/runtut?view=targets", { headers: request("GET").headers }));
    const summary = await list.json();
    assert.equal(summary.summary, true);
    assert.equal(summary.role, "viewer");
    assert.deepEqual(summary.data.targets, state.targets);
    assert.deepEqual(summary.data.roots, [{ id: "root", targetId: "target" }]);
    assert.deepEqual(summary.data.projects[0].updates, [{ metric: "outcome", value: 7, status: "Tercatat" }]);
    assert.deepEqual(summary.data.projects[0].archives, [{ number: 1, result: 4 }]);
    assert.deepEqual((await (await api(request("GET"))).json()).data, state);
  });
});

test("compact changes preserve unrelated records and guard the write after reading", async () => {
  const baseline = { ...blank, targets: [{ id: "existing", actual: 1 }], sources: [{ id: "ref" }] };
  let revision = 5;
  let role = "editor";
  let changeDuringWrite = false;
  let saved;
  await withUpstream((url, options) => {
    if (url.includes("runtut_members")) return Response.json([{ role }]);
    const query = new URL(url).searchParams;
    if (options.method === "PATCH" && changeDuringWrite) revision++;
    if (query.get("revision") !== "eq." + revision) return Response.json([]);
    if (options.method !== "PATCH") return Response.json([{ state: baseline, revision }]);
    assert.equal(query.get("select"), "revision");
    saved = JSON.parse(options.body).state;
    return Response.json([{ revision: ++revision }]);
  }, async () => {
    const changes = { targets: { length: 1, items: [[0, { id: "existing", actual: 2 }]] } };
    const write = (revision, changes) => api(request("PUT", { body: { revision, changes } }));
    assert.deepEqual(await (await write(5, changes)).json(), { revision: 6, role: "editor", loginMethod: "otp" });
    assert.deepEqual(saved, { ...baseline, targets: [{ id: "existing", actual: 2 }] });
    assert.equal((await write(6, { targets: { length: 3, items: [[2, { id: "gap" }], [0, { id: "other" }]] } })).status, 400);
    changeDuringWrite = true;
    assert.equal((await write(6, changes)).status, 409);
    role = "viewer";
    assert.equal((await write(7, changes)).status, 403);
  });
});

test("OTP refuses signup, suppresses account enumeration and sets a protected cookie for a member", async () => {
  let allowed = true;
  await withUpstream((url, options) => {
    if (url.endsWith("/otp")) {
      assert.equal(JSON.parse(options.body).create_user, false);
      return Response.json({ internal: "unknown account" }, { status: 422 });
    }
    if (url.endsWith("/verify")) return Response.json({ access_token: jwt, expires_in: 3600, refresh_token: "do-not-send" });
    return Response.json(allowed ? [{ role: "editor" }] : []);
  }, async () => {
    const email = "synthetic@example.org";
    const sent = await api(request("POST", { body: { action: "send-code", email } }));
    assert.deepEqual(await sent.json(), { ok: true });
    const verify = { body: { action: "verify-code", email, code: "123456" } };
    const signedIn = await api(request("POST", verify));
    assert.equal(signedIn.status, 200);
    const header = signedIn.headers.get("set-cookie");
    for (const flag of ["Secure", "HttpOnly", "SameSite=Strict", "__Host-runtut"]) assert.ok(header.includes(flag));
    assert.equal(signedIn.headers.get("cache-control"), "no-store");
    assert.deepEqual(await signedIn.json(), { ok: true });
    allowed = false;
    const refused = await api(request("POST", verify));
    assert.equal(refused.status, 403);
    assert.equal(refused.headers.get("set-cookie"), null);
    assert.match((await api(request("DELETE"))).headers.get("set-cookie"), /Max-Age=0/);
  });
});
