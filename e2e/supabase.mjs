import { createServer } from "node:http";
import { isolated } from "./environment.mjs";

// Local HTTP double for Auth and PostgREST, shared by Next.js and the browser.
// Never send requests outside loopback or read project credentials.
const id = "10000000-1111-4111-8111-111111111111";
const user = { id, email: "test@example.com", app_metadata: { providers: ["email"] }, user_metadata: {}, aud: "authenticated" };
const session = { access_token: "local-token", token_type: "bearer", expires_in: 3600, refresh_token: "local-refresh", user };
let failRead = false;
let failWrite = false;
let link;
let passwordChanged = false;
let failLogout = false;
let populated = false;
let denyGoogle = false;
let renewSession = false;
let refreshes = 0;
const habit = {
  id: "20000000-1111-4111-8111-111111111111", user_id: id, name: "Leer", type: "build",
  color: "#2563EB", category_id: null, next_habit_id: null, tracking_mode: "check",
  counters: [], unit: null, target_count: null, archived: false, days_active: [1,2,3,4,5,6,7],
  created_at: "2025-01-01T12:00:00Z",
};

createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, isolated.NEXT_PUBLIC_SUPABASE_URL);
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  function send(value, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }
  if (pathname === "/") return send({ link, passwordChanged, refreshes });
  if (pathname === "/scenario") {
    failRead = !!body.failRead;
    failWrite = !!body.failWrite;
    failLogout = !!body.failLogout;
    populated = !!body.populated;
    denyGoogle = !!body.denyGoogle;
    renewSession = !!body.renewSession;
    refreshes = 0;
    link = null;
    passwordChanged = false;
    return send({});
  }
  if (pathname === "/auth/v1/authorize") {
    const target = new URL(searchParams.get("redirect_to"));
    if (target.origin !== isolated.NEXT_PUBLIC_SITE_URL) return send({}, 400);
    if (denyGoogle) target.searchParams.set("error", "access_denied");
    else target.searchParams.set("code", "valid");
    res.writeHead(302, { location: target.href });
    return res.end();
  }
  if (pathname === "/auth/v1/user") {
    if (req.method === "PUT") passwordChanged = !!body.password;
    return send(user);
  }
  if (pathname === "/auth/v1/logout") return failLogout ? send({ message: "Unavailable" }, 422) : send({}, 204);
  if (pathname === "/auth/v1/token") {
    if (searchParams.get("grant_type") === "pkce" && (!body.code_verifier || body.auth_code !== "valid")) {
      return send({ message: "Expired" }, 400);
    }
    if (searchParams.get("grant_type") === "refresh_token") {
      refreshes++;
      return send(session);
    }
    return send(renewSession ? { ...session, expires_in: 5 } : session);
  }
  if (["/auth/v1/signup", "/auth/v1/resend", "/auth/v1/recover"].includes(pathname)) {
    link = searchParams.get("redirect_to");
    if (pathname.endsWith("/signup")) return send(body.email === "pending@example.com" ? user : session);
    return send({});
  }
  if (pathname.startsWith("/rest/v1/")) {
    if (req.headers.authorization !== "Bearer local-token") return send({}, 401);
    if (req.method !== "GET") return failWrite ? send({ message: "Denied" }, 403) : send({ id });
    if (pathname.endsWith("/profiles")) return send([{ name: "Demo" }]);
    if (pathname.endsWith("/habits") && failRead) return send({ message: "Unavailable" }, 403);
    if (pathname.endsWith("/habit_logs")) res.setHeader("Content-Range", "*/0");
    return send(pathname.endsWith("/habits") && populated ? [habit] : []);
  }
  send({}, 404);
}).listen(45432, "127.0.0.1");
