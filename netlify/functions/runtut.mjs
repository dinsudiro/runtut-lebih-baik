import { authNeon, neonConfig, neonSessionCookie, validNeonSession } from "../lib/neon.mjs";

const supabaseCookie = "__Host-runtut";
const neonCookie = "__Host-runtut-neon";
const orgCookie = "__Host-runtut-org";
const orgIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const orgFilter = id => "&organization_id=eq." + id;
const emptyOrgWorkspace = { next: 1, targets: [], projects: [], sources: [], roots: [], problems: [], priorities: [] };
const maxPayloadBytes = 750_000;
const collections = ["targets", "roots", "projects", "sources", "problems", "priorities"];
const responseHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function reply(status, data, cookie) {
  const headers = new Headers(responseHeaders);
  for (const value of [cookie].flat()) if (value) headers.append("Set-Cookie", value);
  return Response.json(data, { status, headers });
}

function provider() {
  const chosen = process.env.RUNTUT_PROVIDER?.trim().toLowerCase() || "supabase";
  if (!["supabase", "neon"].includes(chosen)) throw new Error("Unknown Runtut provider");
  return chosen;
}

function config(kind, appOrigin) {
  if (kind === "neon") return { ...neonConfig(process.env), organizations: process.env.RUNTUT_ORGANIZATIONS === "true", kind, appOrigin, cookieName: neonCookie };
  const origin = new URL(process.env.SUPABASE_URL ?? "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  if (origin.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(origin.hostname) ||
      origin.port || origin.username || origin.password || origin.href !== origin.origin + "/" ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("invalid configuration");
  }
  return { kind, authUrl: origin.origin, dataUrl: origin.origin + "/rest/v1", key, cookieName: supabaseCookie };
}

function upstream(url, client, { token, headers, ...options } = {}) {
  return fetch(url, {
    ...options,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
    headers: {
      ...(client.key ? { apikey: client.key } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  });
}

function cookie(name, token, seconds) {
  return `${name}=${token}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`;
}

function readCookie(request, name) {
  const prefix = name + "=";
  const pair = (request.headers.get("cookie") ?? "").split(";").map(entry => entry.trim())
    .find(entry => entry.startsWith(prefix));
  return pair?.slice(prefix.length) ?? "";
}

function isJwt(value) {
  return typeof value === "string" && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value);
}

async function dataToken(client, credential) {
  if (client.kind === "supabase") return isJwt(credential) ? { token: credential } : { error: 401 };
  if (!validNeonSession(credential)) return { error: 401 };
  const response = await authNeon(client, "/get-session", { session: credential });
  if ([401, 403].includes(response.status)) return { error: response.status };
  if (!response.ok) return { error: 503 };
  const token = response.headers.get("set-auth-jwt");
  return isJwt(token) ? { token } : { error: 401 };
}

async function readJson(request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return null;
  const length = Number(request.headers.get("content-length"));
  if (length > maxPayloadBytes || !request.body) return null;
  const reader = request.body.getReader();
  let bytes = 0;
  let input = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxPayloadBytes) {
        await reader.cancel();
        return null;
      }
      input += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(input + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function validState(data) {
  return Number.isSafeInteger(data?.next) && data.next > 0 &&
    collections.every(key => Array.isArray(data[key]) && data[key].every(item =>
      item && typeof item.id === "string" && /^[A-Za-z0-9_-]{1,180}$/.test(item.id)));
}

function applyWorkspaceChanges(state, changes) {
  if (!changes || Array.isArray(changes) || typeof changes !== "object") return null;
  const data = { ...state };
  for (const [key, change] of Object.entries(changes)) {
    if (key === "next") {
      data.next = change;
      continue;
    }
    if (!collections.includes(key) || !Number.isSafeInteger(change?.length) ||
        change.length < 0 || !Array.isArray(change.items) ||
        change.length > state[key].length + change.items.length) return null;
    const items = state[key].slice(0, change.length);
    const indices = new Set();
    for (const entry of change.items) {
      if (!Array.isArray(entry) || entry.length !== 2) return null;
      const [index, item] = entry;
      if (!Number.isSafeInteger(index) || index < 0 || index >= change.length || indices.has(index)) return null;
      indices.add(index);
      items[index] = item;
    }
    if (items.length !== change.length || Object.keys(items).length !== change.length) return null;
    data[key] = items;
  }
  return validState(data) && new TextEncoder().encode(JSON.stringify(data)).length <= maxPayloadBytes ? data : null;
}

function pick(record, keys) {
  return Object.fromEntries(keys.map(key => [key, record[key]]));
}

function targetListState(state) {
  const targetProjects = new Set(state.targets.map(target => target.project).filter(Boolean));
  return {
    ...Object.fromEntries(collections.map(key => [key, []])),
    next: state.next,
    targets: state.targets.map(target => pick(target, ["id", "title", "unit", "period", "actual", "target", "project", "archived", "direction", "measureUnit"])),
    roots: state.roots.map(root => pick(root, ["id", "targetId"])),
    projects: state.projects.filter(project => targetProjects.has(project.id)).map(project => ({
      ...pick(project, ["id", "stage", "status", "period", "goal", "baseline", "baselinePeriod", "direction", "measureUnit", "startDate", "endDate"]),
      archives: project.archives.filter(archive => Number.isFinite(archive.result)).map(archive =>
        pick(archive, ["number", "period", "goal", "baseline", "baselinePeriod", "result", "resultDate", "resultUpdatedOn", "direction", "measureUnit"])),
      updates: project.updates.filter(update => update.metric === "outcome" && update.status !== "Digantikan").map(update =>
        pick(update, ["metric", "status", "date", "updatedOn", "value"])),
    })),
  };
}

async function getRole(client, token) {
  const result = await upstream(client.dataUrl + "/runtut_members?select=role&limit=1", client, { token });
  if ([401, 403].includes(result.status)) return { error: result.status };
  if (!result.ok) return { error: 503 };
  const rows = await result.json();
  return ["viewer", "editor"].includes(rows[0]?.role) ? { role: rows[0].role } : { error: 403 };
}

function authRequest(client, operation, email, code) {
  if (client.kind === "neon") {
    return operation === "send"
      ? authNeon(client, "/email-otp/send-verification-otp", { body: { email, type: "sign-in" } })
      : authNeon(client, "/sign-in/email-otp", { body: { email, otp: code } });
  }
  const [path, body] = operation === "send" ? ["/otp", { email, create_user: false }] :
    ["/verify", { email, token: code, type: "email" }];
  return upstream(client.authUrl + "/auth/v1" + path, client, { method: "POST", body: JSON.stringify(body) });
}

async function loginSession(client, response) {
  if (client.kind === "neon") {
    const credential = neonSessionCookie(response.headers);
    if (!credential) return { error: 503 };
    return { ...(await dataToken(client, credential)), credential, expires: 3600 };
  }
  const session = await response.json();
  const token = session.access_token;
  const expires = Math.min(3600, Number(session.expires_in));
  if (!isJwt(token) || !Number.isInteger(expires) || expires <= 0) return { error: 503 };
  return { credential: token, token, expires };
}

async function login(client, input) {
  const email = typeof input.email === "string" ? input.email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply(400, { error: "Masukkan email yang valid." });
  if (client.kind === "neon") {
    if (input.action === "sign-up") {
      const password = input.password;
      if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return reply(400, { error: "Buat password 8–128 karakter." });
      }
      const response = await authNeon(client, "/sign-up/email", {
        body: { email, password, name: "Pengguna Runtut", callbackURL: client.appOrigin + "/" },
      });
      if (response.status === 429) return reply(429, { error: "Tunggu sebentar sebelum mencoba daftar lagi." });
      if (response.status >= 500 || [403, 404].includes(response.status)) {
        return reply(503, { error: "Pendaftaran sedang bermasalah. Coba lagi nanti." });
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const existing = ["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"].includes(result?.code);
        if (!existing) return reply(400, { error: "Email atau password belum bisa dipakai. Periksa lalu coba lagi." });
      }
      return reply(200, { ok: true, verifyEmail: !result?.token });
    }
    if (input.action === "resend-signup-code" || input.action === "verify-signup-code") {
      const sending = input.action === "resend-signup-code";
      if (!sending && (typeof input.code !== "string" || !/^\d{6}$/.test(input.code))) {
        return reply(400, { error: "Masukkan kode enam angka dari email." });
      }
      const result = await authNeon(client, sending ? "/email-otp/send-verification-otp" : "/email-otp/verify-email", {
        body: sending ? { email, type: "email-verification" } : { email, otp: input.code },
      });
      if (result.status === 429) return reply(429, { error: "Tunggu sebentar sebelum mencoba lagi." });
      if (result.status >= 500 || result.status === 404) return reply(503, { error: "Verifikasi email sedang bermasalah. Coba lagi nanti." });
      if (!result.ok && !sending) return reply(400, { error: "Kode belum cocok atau sudah kedaluwarsa. Periksa kode atau minta yang baru." });
      return reply(200, { ok: true });
    }
    if (input.action === "send-reset-code") {
      let result = await authNeon(client, "/email-otp/request-password-reset", { body: { email } });
      if (result.status === 404) result = await authNeon(client, "/forget-password/email-otp", { body: { email } });
      if (result.status === 429) return reply(429, { error: "Tunggu sebentar sebelum meminta kode lagi." });
      if (!result.ok && result.status !== 400) return reply(503, { error: "Pengiriman kode sedang terganggu." });
      return reply(200, { ok: true });
    }
    const password = input.password;
    if (input.action === "reset-password") {
      if (typeof password !== "string" || password.length < 8 || password.length > 128 ||
          typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
        return reply(400, { error: "Masukkan kode enam angka dan password 8–128 karakter." });
      }
      const reset = await authNeon(client, "/email-otp/reset-password", { body: { email, otp: input.code, password } });
      if (reset.status === 429) return reply(429, { error: "Terlalu banyak percobaan. Tunggu sebentar." });
      if (reset.status >= 500 || [403, 404].includes(reset.status)) return reply(503, { error: "Pemulihan password sedang terganggu." });
      return reset.ok ? reply(200, { ok: true }) : reply(400, { error: "Kode atau password baru ditolak. Periksa kembali atau minta kode baru." });
    }
    if (input.action === "password-login") {
      if (typeof password !== "string" || !password.length || password.length > 128) {
        return reply(400, { error: "Masukkan password yang valid." });
      }
      const response = await authNeon(client, "/sign-in/email", { body: { email, password, rememberMe: false } });
      if (response.status === 429) return reply(429, { error: "Terlalu banyak percobaan. Tunggu sebentar." });
      if (response.status >= 500 || response.status === 404) return reply(503, { error: "Login sedang terganggu." });
      if (response.status === 403 && (await response.json().catch(() => ({})))?.code === "EMAIL_NOT_VERIFIED") {
        return reply(403, { error: "Cek email untuk verifikasi akun, lalu coba masuk lagi." });
      }
      if (!response.ok) return reply(401, { error: "Email atau password salah." });
      return await finishLogin(client, response, input.organizationCode);
    }
  }
  if (input.action === "send-code") {
    const response = await authRequest(client, "send", email);
    if (response.status === 429) return reply(429, { error: "Tunggu sebentar sebelum meminta kode lagi." });
    if (client.kind === "neon" && [403, 404].includes(response.status)) {
      return reply(503, { error: "Login Neon belum siap. Periksa domain tepercaya dan pengaturan Email OTP." });
    }
    if (response.status >= 500) return reply(503, { error: "Pengiriman kode sedang terganggu." });
    return reply(200, { ok: true });
  }
  if (input.action !== "verify-code" || typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
    return reply(400, { error: "Masukkan kode enam angka dari email." });
  }
  const response = await authRequest(client, "verify", email, input.code);
  if (response.status === 429) return reply(429, { error: "Terlalu banyak percobaan. Tunggu sebentar." });
  if (response.status >= 500) return reply(503, { error: "Login sedang terganggu." });
  if (!response.ok) return reply(401, { error: "Kode salah atau sudah kedaluwarsa." });
  return await finishLogin(client, response);
}

async function orgRpc(client, token, operation, input) {
  const result = await upstream(client.dataUrl + "/rpc/runtut_org_" + operation, client, {
    token, method: "POST", body: JSON.stringify(input),
  });
  if (!result.ok) return { status: [400, 401, 403, 409, 429].includes(result.status) ? result.status : 503 };
  return { data: await result.json(), status: 200 };
}

async function finishOrganizationLogin(client, session, code) {
  if (code && (typeof code !== "string" || !/^\d{6}$/.test(code))) {
    return reply(400, { error: "Masukkan kode organisasi 6 digit." });
  }
  const result = code ? await orgRpc(client, session.token, "enter", { code })
    : await orgRpc(client, session.token, "session", { org: null });
  if (!result.data) return reply(result.status, { error: "Akses organisasi belum dapat diperiksa." });
  const { error, organization, superadmin } = result.data;
  if (error === "rate") return reply(429, { error: "Terlalu banyak percobaan kode. Coba lagi dalam 15 menit." });
  if (error === "verify") return reply(403, { error: "Verifikasi email akun kamu sebelum bergabung." });
  if (code ? !organization : !superadmin) {
    return reply(403, { error: code ? "Kode organisasi tidak cocok." : "Masukkan kode organisasi 6 digit." });
  }
  return reply(200, { ok: true, superadmin, organization }, [
    cookie(client.cookieName, session.credential, session.expires),
    cookie(orgCookie, organization?.id ?? "", organization ? session.expires : 0),
  ]);
}

async function orgManagement(request, client, token, id, view, membership) {
  if (view === "superadmin") {
    if (!membership.superadmin) return reply(403, { error: "Halaman ini khusus Superadmin." });
    if (request.method !== "PUT") return reply(405, { error: "Metode tidak tersedia." });
    const input = await readJson(request);
    if (!input || !["org_name", "person_name", "person_email"].every(key =>
      typeof input[key] === "string" && input[key].trim())) {
      return reply(400, { error: "Lengkapi nama organisasi, nama PIC, dan email PIC." });
    }
    const result = await orgRpc(client, token, "register", {
      org_name: input.org_name.trim(), person_name: input.person_name.trim(), person_email: input.person_email.trim(),
    });
    return reply(result.status, result.data ?? { error: "Organisasi belum bisa dibuat. Periksa isian lalu coba lagi." });
  }
  if (!membership.organization?.pic) return reply(403, { error: "Halaman ini khusus PIC organisasi." });
  const input = request.method === "GET" ? { operation: "read", payload: {} } : await readJson(request);
  if (!input || !["read", "settings", "member"].includes(input.operation) || !input.payload ||
      (request.method === "PUT" && input.operation === "read")) {
    return reply(400, { error: "Pengaturan organisasi tidak valid." });
  }
  const result = await orgRpc(client, token, "manage", { org: id, operation: input.operation, payload: input.payload });
  if (result.data?.error === "account") return reply(400, { error: "Anggota perlu daftar dan verifikasi email dulu." });
  return reply(result.status, result.data ?? { error: "Pengaturan organisasi belum bisa diproses." });
}

async function finishLogin(client, response, organizationCode) {
  const session = await loginSession(client, response);
  if (session.error) return reply(session.error, { error: "Sesi tidak dapat dibuka." });
  if (client.organizations) return await finishOrganizationLogin(client, session, organizationCode);
  const membership = await getRole(client, session.token);
  if (membership.error === 403 && client.kind === "neon") {
    return reply(403, { error: "Akun kamu belum punya akses ruang kerja. Minta pengelola menambahkan email kamu." });
  }
  if (membership.error) return reply(membership.error, { error: "Akun belum mendapat akses ruang kerja." });
  return reply(200, { ok: true }, cookie(client.cookieName, session.credential, session.expires));
}

const profileFields = ["display_name", "job_title", "directorate"];

function profileData(row) {
  return Object.fromEntries(profileFields.map(key => [key, row[key]]));
}

async function profileRequest(request, client, token, orgId) {
  const table = orgId ? "runtut_org_members" : "runtut_members";
  const url = client.dataUrl + "/" + table + "?select=user_id,role," + profileFields.join(",") +
    (orgId ? orgFilter(orgId) : "");
  let changes;
  if (request.method === "PUT") {
    const input = await readJson(request);
    if (!input || !profileFields.every(key => typeof input[key] === "string" && input[key].trim().length <= 100)) {
      return reply(400, { error: "Isi tiap kolom dengan maksimal 100 karakter." });
    }
    changes = Object.fromEntries(profileFields.map(key => [key, input[key].trim()]));
  }
  const current = await upstream(url + "&limit=2", client, { token });
  if (!current.ok) return reply(503, { error: "Data diri belum bisa dibuka. Coba lagi." });
  const rows = await current.json();
  if (rows.length !== 1 || typeof rows[0].user_id !== "string" || !["viewer", "editor"].includes(rows[0].role)) {
    return reply(403, { error: "Akses data diri tidak tersedia." });
  }
  if (!changes) return reply(200, { profile: profileData(rows[0]) });
  const saved = await upstream(url + "&user_id=eq." + encodeURIComponent(rows[0].user_id), client, {
    token, method: "PATCH", body: JSON.stringify(changes), headers: { Prefer: "return=representation" },
  });
  if (!saved.ok) return reply(503, { error: "Data diri belum tersimpan. Coba lagi." });
  const updated = await saved.json();
  return updated.length === 1
    ? reply(200, { profile: profileData(updated[0]) })
    : reply(403, { error: "Akses data diri tidak tersedia." });
}

export default async function handler(request) {
  try {
    const method = request.method;
    const requestUrl = new URL(request.url);
    const origin = requestUrl.origin;
    if (!["GET", "POST", "PUT", "DELETE"].includes(method)) return reply(405, { error: "Metode tidak tersedia." });
    if (method !== "GET" && request.headers.get("origin") !== origin) return reply(403, { error: "Permintaan ditolak." });
    const kind = provider();
    const name = kind === "neon" ? neonCookie : supabaseCookie;
    const credential = readCookie(request, name);
    if (method === "DELETE") {
      if (kind === "neon" && validNeonSession(credential)) {
        try { await authNeon(config(kind, origin), "/sign-out", { session: credential, method: "POST" }); }
        catch { /* The local session cookie is still cleared. */ }
      }
      return reply(200, { ok: true }, [cookie(name, "", 0), cookie(orgCookie, "", 0)]);
    }
    const client = config(kind, origin);
    if (method === "POST") {
      const input = await readJson(request);
      return input ? await login(client, input) : reply(400, { error: "Permintaan tidak valid." });
    }

    const { token, error } = await dataToken(client, credential);
    const loginMethod = kind === "neon" ? "password" : "otp";
    if (error) return reply(error, {
      error: error === 401 ? "Masuk untuk membuka ruang kerja." : "Akses ruang kerja tidak tersedia.",
      loginMethod, organizations: client.organizations === true,
    });
    const view = requestUrl.searchParams.get("view");
    let organizationSession;
    let orgId;
    if (client.organizations) {
      const selected = readCookie(request, orgCookie);
      orgId = orgIdPattern.test(selected) ? selected : null;
      const expected = request.headers.get("x-runtut-organization");
      if ((expected && expected !== orgId) || (method === "PUT" && orgId && expected !== orgId)) {
        return reply(409, { error: "Organisasi aktif berubah. Muat ulang halaman." });
      }
      const result = await orgRpc(client, token, "session", { org: orgId });
      if (!result.data) return reply(result.status, { error: "Akses organisasi belum dapat diperiksa.", loginMethod, organizations: true });
      organizationSession = result.data;
      if (view === "organization" || view === "superadmin") {
        return await orgManagement(request, client, token, orgId, view, organizationSession);
      }
      if (!organizationSession.organization) {
        if (!orgId && organizationSession.superadmin && method === "GET" && view !== "profile") {
          return reply(200, {
            data: emptyOrgWorkspace, revision: 0, role: "viewer", loginMethod,
            organizations: true, superadmin: true, organization: null, adminOnly: true,
          });
        }
        return reply(403, { error: "Masuk kembali dengan kode organisasi.", loginMethod, organizations: true });
      }
    }
    if (view === "profile") return await profileRequest(request, client, token, orgId);
    const path = client.dataUrl + (orgId ? "/runtut_org_workspace?organization_id=eq." + orgId : "/runtut_workspace?id=eq.1");
    const readPath = path + "&select=state,revision";
    // Workspace reads are also guarded by RLS. The handler still checks membership
    // before returning any data. Writes wait for the editor check.
    const [membership, read, input] = await Promise.all([
      organizationSession?.organization ?? getRole(client, token),
      method === "GET" ? upstream(readPath, client, { token }) : null,
      method === "PUT" ? readJson(request) : null,
    ]);
    if (membership.error) return reply(membership.error, { error: "Akses ruang kerja tidak tersedia.", loginMethod });
    let result = read;
    let compact = false;
    if (method === "PUT") {
      if (membership.role !== "editor") return reply(403, { error: "Akun ini hanya bisa melihat data." });
      const invalid = () => reply(400, { error: "Data tidak valid atau melebihi batas ukuran ruang kerja." });
      if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0) {
        return invalid();
      }
      const revisionFilter = "&revision=eq." + input.revision;
      let data = input.data;
      compact = input.compact === true || Object.hasOwn(input, "changes");
      if (Object.hasOwn(input, "changes")) {
        const previous = await upstream(readPath + revisionFilter, client, { token });
        if (!previous.ok) return reply(previous.status === 401 || previous.status === 403 ? previous.status : 503,
          { error: "Data belum dapat diproses. Coba lagi." });
        const [row] = await previous.json();
        if (!row) return reply(409, { error: "Data sudah berubah. Muat ulang sebelum menyimpan." });
        data = applyWorkspaceChanges(row.state, input.changes);
      }
      if (!validState(data)) return invalid();
      result = await upstream((compact ? path + "&select=revision" : readPath) + revisionFilter, client, {
        token, method: "PATCH", body: JSON.stringify({ state: data }), headers: { Prefer: "return=representation" },
      });
    }
    if (result.status === 401 || result.status === 403) return reply(result.status, { error: "Akses ruang kerja tidak tersedia." });
    if (!result.ok) return reply(503, { error: "Data belum dapat diproses. Coba lagi." });
    const rows = await result.json();
    if (!rows.length && method === "PUT") return reply(409, { error: "Data sudah berubah. Muat ulang sebelum menyimpan." });
    if (!rows.length) return reply(503, { error: "Ruang kerja belum disiapkan." });
    const metadata = { revision: rows[0].revision, role: membership.role, loginMethod,
      ...(organizationSession && { organizations: true, ...organizationSession }) };
    if (compact) return reply(200, metadata);
    const state = rows[0].state;
    if (requestUrl.searchParams.get("view") === "targets" && JSON.stringify(state).length > 32_000) {
      return reply(200, { ...metadata, data: targetListState(state), summary: true });
    }
    return reply(200, { ...metadata, data: state });
  } catch {
    return reply(503, { error: "Ruang kerja belum siap atau koneksi sedang terganggu." });
  }
}
