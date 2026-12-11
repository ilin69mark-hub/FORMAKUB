#!/usr/bin/env node
// Одноразовая проверка локального входа в админку: OIDC login → callback → /admin 200.
// Использует одноразовый локальный реалм (.local/keycloak), не production.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.APP_BASE_URL ?? "http://localhost:3000";
const PASS = fs.readFileSync(path.resolve(".local/keycloak/admin.pass"), "utf8").trim();

function cookieHeader(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
}
function storeCookies(jar, res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const c of raw) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
}

const jar = {};

// 1. store
const store = await fetch(`${BASE}/`, { redirect: "manual" });
console.log(`GET / -> ${store.status}`);

// 2. login → keycloak
const login = await fetch(`${BASE}/api/auth/login?returnTo=%2Fadmin`, {
  redirect: "manual",
  headers: { cookie: cookieHeader(jar) },
});
storeCookies(jar, login);
const authUrl = login.headers.get("location");
console.log(`GET /api/auth/login -> ${login.status} → ${authUrl?.slice(0, 80)}...`);
if (login.status !== 307 || !authUrl) throw new Error("login did not redirect to Keycloak");

// 3. форма логина Keycloak
const formRes = await fetch(authUrl, { headers: { cookie: cookieHeader(jar) } });
const formHtml = await formRes.text();
storeCookies(jar, formRes);
const action = formHtml.match(/action="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
if (!action) throw new Error("Keycloak login form not found");
console.log(`GET keycloak auth form -> ${formRes.status}`);

// 4. POST кредов
const postRes = await fetch(action, {
  method: "POST",
  redirect: "manual",
  headers: {
    cookie: cookieHeader(jar),
    "content-type": "application/x-www-form-urlencoded",
  },
  body: new URLSearchParams({ username: "admin", password: PASS, credentialId: "" }),
});
storeCookies(jar, postRes);
const afterPost = postRes.headers.get("location");
console.log(`POST keycloak login -> ${postRes.status} → ${afterPost?.slice(0, 60)}...`);
if (postRes.status !== 302 && postRes.status !== 303) throw new Error("Keycloak rejected credentials");

// 5. callback
const cbRes = await fetch(afterPost, {
  redirect: "manual",
  headers: { cookie: cookieHeader(jar) },
});
storeCookies(jar, cbRes);
const cbTarget = cbRes.headers.get("location");
console.log(`GET /api/auth/callback -> ${cbRes.status} → ${cbTarget}`);
if (![302, 303, 307].includes(cbRes.status)) throw new Error("callback failed");

// 6. /admin со сессией
const adminUrl = cbTarget.startsWith("http") ? cbTarget : `${BASE}${cbTarget}`;
const admin = await fetch(adminUrl, {
  redirect: "manual",
  headers: { cookie: cookieHeader(jar) },
});
storeCookies(jar, admin);
console.log(`GET /admin -> ${admin.status} (location: ${admin.headers.get("location") ?? "-"})`);
if (admin.status !== 200) throw new Error(`/admin expected 200, got ${admin.status}`);

// 7. /admin без сессии (новый клиент) → редирект на вход
const anon = await fetch(`${BASE}/admin`, { redirect: "manual" });
console.log(`GET /admin (anon) -> ${anon.status} → ${anon.headers.get("location")}`);
if (anon.status !== 307) throw new Error("anonymous /admin should redirect to login");

console.log("OK: store + admin login flow verified");
