#!/usr/bin/env node
// Проверка снятых верхних лимитов QA-запуска: maxTestsPerGroup (было 500) и
// randomConfigs (было 200). Нижние границы (10 / 0) должны остаться.
// Расходует 3 admin-мутации (rate-limit 6/10 мин).
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.APP_BASE_URL ?? "http://localhost:3000";
const PASS = fs.readFileSync(path.resolve(".local/keycloak/admin.pass"), "utf8").trim();

const jar = {};
function cookieHeader() {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
}
function storeCookies(res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
}
async function postQa(body) {
  const res = await fetch(`${BASE}/api/admin/qa`, {
    method: "POST",
    headers: { cookie: cookieHeader(), "content-type": "application/json", origin: BASE },
    body: JSON.stringify(body),
  });
  return { status: res.status, payload: await res.json().catch(() => null) };
}

// login
let r = await fetch(`${BASE}/api/auth/login?returnTo=%2Fadmin`, { redirect: "manual" });
storeCookies(r);
r = await fetch(r.headers.get("location"));
storeCookies(r);
const action = (await r.text()).match(/action="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
r = await fetch(action, {
  method: "POST",
  redirect: "manual",
  headers: { cookie: cookieHeader(), "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ username: "admin", password: PASS, credentialId: "" }),
});
storeCookies(r);
r = await fetch(r.headers.get("location"), { redirect: "manual", headers: { cookie: cookieHeader() } });
storeCookies(r);
r = await fetch(r.headers.get("location"), { redirect: "manual", headers: { cookie: cookieHeader() } });
storeCookies(r);
if (r.status !== 200) throw new Error(`login failed: /admin -> ${r.status}`);
console.log("login OK (/admin 200)");

// 1. Один запуск со значениями выше старых лимитов:
//    maxTestsPerGroup 2000 (было ≤500), randomConfigs 1000 (было ≤200).
const big = await postQa({
  groups: ["geometry", "stress"],
  intensity: "quick",
  randomConfigs: 1000,
  maxTestsPerGroup: 2000,
  seed: 7,
  moduleTypes: ["base", "sink", "drawers", "tall"],
});
console.log(`POST maxTestsPerGroup=2000, randomConfigs=1000 -> ${big.status}`);
if (big.status !== 200) throw new Error(`expected 200, got ${big.status}: ${JSON.stringify(big.payload)}`);

const runId = big.payload.data.id;
const seen = big.payload.data.params ?? {};
console.log(`params: maxTestsPerGroup=${seen.maxTestsPerGroup}, randomConfigs=${seen.randomConfigs}`);
if (seen.maxTestsPerGroup !== 2000 || seen.randomConfigs !== 1000) {
  throw new Error("params not preserved: " + JSON.stringify(seen));
}

// 2. Нижние границы работают (оба запроса валидируются до старта — 422, не 409).
const tooSmall = await postQa({ groups: ["geometry"], maxTestsPerGroup: 5 });
console.log(`POST maxTestsPerGroup=5 -> ${tooSmall.status} (ожидается 422)`);
if (tooSmall.status !== 422) throw new Error("min(10) should reject 5");

const negativeRandom = await postQa({ groups: ["geometry"], randomConfigs: -1 });
console.log(`POST randomConfigs=-1 -> ${negativeRandom.status} (ожидается 422)`);
if (negativeRandom.status !== 422) throw new Error("min(0) should reject -1");

// 3. Дождаться завершения большого запуска.
let status = "queued";
for (let i = 0; i < 120 && status !== "completed" && status !== "failed"; i += 1) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const detail = await (
    await fetch(`${BASE}/api/admin/qa/${runId}`, { headers: { cookie: cookieHeader() } })
  ).json();
  status = detail?.data?.run?.status ?? status;
}
const detail = await (
  await fetch(`${BASE}/api/admin/qa/${runId}`, { headers: { cookie: cookieHeader() } })
).json();
const run = detail.data.run;
console.log(
  `run ${runId}: status=${run.status}, params maxTestsPerGroup=${run.params.maxTestsPerGroup} randomConfigs=${run.params.randomConfigs}`,
);
if (status !== "completed") throw new Error(`run not completed: ${status}`);
console.log("OK: верхние лимиты сняты, нижние (10/0) сохранены");
