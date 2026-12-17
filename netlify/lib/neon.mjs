// Use the documented HTTPS endpoints. No database owner key or connection string is needed.
const upstreamCookie = "__Secure-neon-auth.session_token";
const sessionPattern = /^[A-Za-z0-9._~%+\/=!-]{1,3500}$/;

function endpoint(value, label, path) {
  const url = new URL(value?.trim());
  const parts = url.hostname.split(".");
  const endpointPath = url.pathname.replace(/\/$/, "");
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.search || url.hash ||
      !url.hostname.endsWith(".neon.tech") || !/^ep-[a-z0-9-]+$/.test(parts[0]) ||
      parts[1] !== label || !path.test(endpointPath)) {
    throw new Error("Invalid Neon endpoint");
  }
  return {
    url: url.origin + endpointPath,
    branch: parts.filter((_, index) => index !== 1).join("."),
    database: endpointPath.split("/")[1],
  };
}

export function neonConfig(env) {
  const auth = endpoint(env.NEON_AUTH_URL, "neonauth", /^\/[\w-]+\/auth$/);
  const data = endpoint(env.NEON_DATA_API_URL, "apirest", /^\/[\w-]+\/rest\/v1$/);
  if (auth.branch !== data.branch || auth.database !== data.database) {
    throw new Error("Neon Auth and Data API must use the same branch and database");
  }
  return { authUrl: auth.url, dataUrl: data.url };
}

export function neonSessionCookie(headers) {
  for (const line of headers.getSetCookie()) {
    const [pair] = line.split(";", 1);
    const prefix = upstreamCookie + "=";
    if (pair.startsWith(prefix)) {
      const value = pair.slice(prefix.length);
      if (sessionPattern.test(value)) return value;
    }
  }
  return "";
}

export function authNeon(client, path, { session, body, method } = {}) {
  return fetch(client.authUrl + path, {
    method: method ?? (body ? "POST" : "GET"),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
    headers: {
      Origin: client.appOrigin,
      ...(session && sessionPattern.test(session) ? { Cookie: upstreamCookie + "=" + session } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export function validNeonSession(value) {
  return typeof value === "string" && sessionPattern.test(value);
}
