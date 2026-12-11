#!/usr/bin/env node
/**
 * Browser smoke via Chrome DevTools Protocol (no extra npm dependencies).
 * Requires: Chrome with --remote-debugging-port, running app + disposable Keycloak.
 * Env: SMOKE_BASE_URL, CHROME_PORT, SMOKE_VIEWER_PASS, SMOKE_ADMIN_PASS, SMOKE_PUBLISHER_PASS.
 */
import { readFileSync } from "node:fs";

const base = process.env.SMOKE_BASE_URL || "http://localhost:3010";
const chromePort = process.env.CHROME_PORT || "9222";
const onlyNoPrice = process.env.SMOKE_ONLY_NO_PRICE === "1";
const onlyNav = process.env.SMOKE_ONLY_NAV === "1";
const KITCHEN_CONFIG = {
  version: 1,
  kind: "kitchen",
  modules: [
    { id: "m-base", type: "base", width: 60, height: 72, depth: 60, shelves: 1, drawers: 0 },
  ],
  bodyMaterial: "mdf",
  bodyFinish: "sand",
  facadeMaterial: "mdf",
  facadeFinish: "graphite",
  facadeStyle: "flat",
  countertop: "ldsp_hpl",
  countertopThickness: 38,
  handle: "profile",
  hinge: "soft",
  pushToOpen: false,
  plinth: true,
  plinthHeight: 10,
  plinthMaterial: "ldsp",
  plinthThickness: 16,
  plinthFinish: "pvc2",
  plinthMount: "clips",
  underCabinetLighting: false,
  lighting: {
    voltage: 24,
    powerPerMeter: 9.6,
    colorTemp: 3000,
    profile: "surface",
    diffuser: "frosted",
    control: "switch",
  },
  supports: { systemId: "standard", maxSpanCm: 60, maxLoadKgPerLeg: 40 },
  sidePanels: 0,
  promoCode: "",
};
const NAV_LEAD_CONFIG = {
  ...KITCHEN_CONFIG,
  modules: [
    { id: "m-base-1", type: "base", width: 60, height: 85, depth: 55.8, shelves: 1, drawers: 0 },
    { id: "m-base-2", type: "base", width: 60, height: 85, depth: 55.8, shelves: 1, drawers: 0 },
  ],
};
const pass = (name) => readFileSync(process.env[name], "utf8");
const viewerPass = pass("SMOKE_VIEWER_PASS");
const adminPass = pass("SMOKE_ADMIN_PASS");
const publisherPass = pass("SMOKE_PUBLISHER_PASS");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const target = await fetch(
  `http://localhost:${chromePort}/json/new?${encodeURIComponent("about:blank")}`,
  { method: "PUT" },
).then((response) => {
  if (!response.ok) throw new Error(`Chrome /json/new: HTTP ${response.status}`);
  return response.json();
});

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const eventWaiters = new Map();
const jsErrors = [];

ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
  if (message.method) {
    const waiters = eventWaiters.get(message.method);
    if (waiters?.length) {
      const waiter = waiters.shift();
      waiter.resolve(message.params);
    }
  }
  if (message.method === "Runtime.exceptionThrown") {
    jsErrors.push(message.params?.exceptionDetails?.text ?? "JS exception");
  }
  if (message.method === "Log.entryAdded" && message.params?.entry?.level === "error") {
    const text = message.params.entry.text ?? "";
    if (!/401|403|Failed to load resource/.test(text)) jsErrors.push(text);
  }
});

function waitEvent(method, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const waiters = eventWaiters.get(method) ?? [];
    const waiter = {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject,
    };
    const timer = setTimeout(() => {
      const current = eventWaiters.get(method) ?? [];
      const index = current.indexOf(waiter);
      if (index >= 0) current.splice(index, 1);
      reject(new Error(`timeout event ${method}`));
    }, timeoutMs);
    waiters.push(waiter);
    eventWaiters.set(method, waiters);
  });
}

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || "Runtime.evaluate failed");
  }
  return result.result?.value;
}

async function waitFor(predicate, timeoutMs = 15000, label = "condition") {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (await predicate()) return true;
    } catch {
      // page may be navigating
    }
    await sleep(150);
  }
  throw new Error(`timeout: ${label}`);
}

async function navigate(url) {
  const loaded = waitEvent("Page.loadEventFired", 20000);
  await send("Page.navigate", { url });
  await loaded.catch(() => undefined);
  await waitFor(
    async () => (await evaluate("document.readyState")) === "complete",
    15000,
    `load ${url}`,
  );
}

async function currentUrl() {
  return evaluate("location.href");
}

let compositionClientIp = 1;
async function api(method, path, body) {
  const payload = body === undefined ? "" : JSON.stringify(body);
  const extraHeaders =
    path.includes("/api/admin/compositions") ||
    path.includes("composition-transition")
      ? { "X-Forwarded-For": `198.51.100.${compositionClientIp++}` }
      : {};
  return evaluate(`(async () => {
    const response = await fetch(${JSON.stringify(path)}, {
      method: ${JSON.stringify(method)},
      headers: { "Content-Type": "application/json", "Origin": location.origin, ...${JSON.stringify(extraHeaders)} },
      ${body === undefined ? "" : `body: ${JSON.stringify(payload)},`}
      credentials: "same-origin",
    });
    let json = null;
    try { json = await response.json(); } catch {}
    return { status: response.status, json };
  })()`);
}

async function login(user, password) {
  await send("Network.clearBrowserCookies");
  await navigate(`${base}/admin`);
  await waitFor(
    async () => (await evaluate("Boolean(document.querySelector('#username'))")),
    15000,
    "Keycloak login form",
  );
  await evaluate(`(() => {
    document.querySelector('#username').value = ${JSON.stringify(user)};
    document.querySelector('#password').value = ${JSON.stringify(password)};
    document.querySelector('#kc-form-login').submit();
    return true;
  })()`);
  await waitFor(
    async () => (await currentUrl()).startsWith(`${base}/admin`),
    20000,
    `login ${user}`,
  );
  try {
    await waitFor(
      async () => (await evaluate("document.body.innerText")).toLowerCase().includes("calculation admin"),
      10000,
      "admin shell",
    );
  } catch (error) {
    console.error("LOGIN DEBUG url=", await currentUrl());
    console.error("LOGIN DEBUG body=", (await evaluate("document.body.innerText")).slice(0, 600));
    throw error;
  }
}

async function logout() {
  const loaded = waitEvent("Page.loadEventFired", 20000);
  await evaluate(`(() => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/api/auth/logout';
    document.body.appendChild(form);
    form.submit();
    return true;
  })()`).catch(() => undefined);
  await loaded.catch(() => undefined);
  await sleep(500);
  const afterLogoutApi = await api("GET", "/api/admin/parameters");
  return { apiStatus: afterLogoutApi.status };
}

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function clickSelector(selector) {
  await waitFor(
    async () =>
      Boolean(
        await evaluate(
          `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
        ),
      ),
    15000,
    `selector ${selector}`,
  );
  const clicked = await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    element.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`element not found: ${selector}`);
}

async function clickLinkByText(text, href) {
  await waitFor(
    async () =>
      Boolean(
        await evaluate(`Boolean([...document.querySelectorAll("a")].find(
          (element) =>
            element.getAttribute("href") === ${JSON.stringify(href)} &&
            element.textContent.includes(${JSON.stringify(text)}),
        ))`),
      ),
    15000,
    `link ${text} -> ${href}`,
  );
  const clicked = await evaluate(`(() => {
    const link = [...document.querySelectorAll("a")].find(
      (element) =>
        element.getAttribute("href") === ${JSON.stringify(href)} &&
        element.textContent.includes(${JSON.stringify(text)}),
    );
    if (!link) return false;
    link.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`link not found: ${text} -> ${href}`);
}

async function waitPath(pattern, label) {
  await waitFor(
    async () => pattern.test(new URL(await currentUrl()).pathname),
    15000,
    label,
  );
  return new URL(await currentUrl()).pathname;
}

async function clickButtonByText(text) {
  await waitFor(
    async () =>
      Boolean(
        await evaluate(`Boolean([...document.querySelectorAll("button")].find(
          (button) => button.textContent.includes(${JSON.stringify(text)}) && !button.disabled,
        ))`),
      ),
    15000,
    `button ${text}`,
  );
  const clicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll("button")].find(
      (element) => element.textContent.includes(${JSON.stringify(text)}) && !element.disabled,
    );
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`button not found: ${text}`);
}

async function setInputValue(selector, value) {
  const ok = await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    ).set;
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`input not found: ${selector}`);
}

/**
 * Проверка возвратов: каждый переход detail → back должен вернуть на
 * страницу, с которой был открыт detail, а не в жёстко заданный раздел.
 */
async function runNavigationChecks() {
  await navigate(`${base}/admin/projects`);
  await clickSelector('a[href^="/admin/projects/"]');
  const projectPath = await waitPath(
    /^\/admin\/projects\/[a-z0-9]{8}$/,
    "project card",
  );
  const projectId = projectPath.split("/").pop();
  record("nav: projects -> project card", true, projectPath);

  await clickLinkByText("← Назад", "/admin/projects");
  await waitPath(/^\/admin\/projects$/, "project card -> back");
  record("nav: project card -> back -> projects", true);

  for (const section of ["materials", "works", "facades", "countertop"]) {
    await navigate(`${base}${projectPath}`);
    await clickSelector(`a[href="${projectPath}/${section}"]`);
    await waitPath(new RegExp(`^${projectPath}/${section}$`), section);
    await clickLinkByText("← Назад в проект", projectPath);
    await waitPath(new RegExp(`^${projectPath}$`), `back from ${section}`);
    record(`nav: project -> ${section} -> back -> project`, true);
  }

  await navigate(`${base}${projectPath}`);
  await clickSelector(`a[href="/admin/calculations/${projectId}"]`);
  await waitPath(new RegExp(`^/admin/calculations/${projectId}$`), "inspector");
  await clickLinkByText("← Назад", "/admin/calculations");
  await waitPath(new RegExp(`^${projectPath}$`), "back to project from inspector");
  record("nav: project -> inspector -> back -> project", true);

  const createdLead = await api("POST", "/api/leads", {
    config: NAV_LEAD_CONFIG,
    customer: {
      name: "Smoke Nav",
      contact: "+79990000000",
      preferredContact: "phone",
      consent: true,
    },
    source: "smoke",
    interest: "kitchen",
    projectId,
  });
  record(
    "nav: lead created for back-check",
    createdLead.status === 201 && Boolean(createdLead.json?.leadId),
    String(createdLead.status),
  );
  if (createdLead.status === 201 && createdLead.json?.leadId) {
    const leadPath = `/admin/leads/${createdLead.json.leadId}`;
    await navigate(`${base}/admin/leads`);
    await clickSelector(`a[href="${leadPath}"]`);
    await waitPath(new RegExp(`^${leadPath}$`), "lead card");
    await clickSelector(`a[href="${projectPath}"]`);
    await waitPath(new RegExp(`^${projectPath}$`), "project from lead");
    await waitFor(
      async () =>
        Boolean(
          await evaluate(`[...document.querySelectorAll("input")].some(
            (input) => input.value === "Smoke Nav",
          )`),
        ),
      15000,
      "economics customer prefill",
    );
    const prefilled = await evaluate(`(() => {
      const values = [...document.querySelectorAll("input")].map((input) => input.value);
      return values.includes("Smoke Nav") && values.includes("+79990000000");
    })()`);
    record("nav: economics prefilled from lead", prefilled);
    const aligned = await evaluate(`(() => {
      const inputs = [...document.querySelectorAll("input")].slice(0, 6);
      if (inputs.length < 6) return false;
      const tops = inputs.map((input) => Math.round(input.getBoundingClientRect().top));
      return (
        tops[0] === tops[1] &&
        tops[2] === tops[3] &&
        tops[4] === tops[5] &&
        tops[0] < tops[2] &&
        tops[2] < tops[4]
      );
    })()`);
    record("nav: economics form aligned in 2 columns", aligned);
    await clickLinkByText("← Назад", "/admin/projects");
    await waitPath(new RegExp(`^${leadPath}$`), "back to lead card");
    record("nav: lead -> project -> back -> lead", true);
    await clickLinkByText("← Назад", "/admin/leads");
    await waitPath(/^\/admin\/leads$/, "back to leads");
    record("nav: lead card -> back -> leads", true);
  }

  await navigate(`${base}/admin/projects`);
  await clickSelector('a[href^="/admin/calculations/"]');
  await waitPath(/^\/admin\/calculations\/[a-z0-9]{8}$/, "inspector from projects");
  await clickLinkByText("← Назад", "/admin/calculations");
  await waitPath(/^\/admin\/projects$/, "back to projects from inspector");
  record("nav: projects -> inspector -> back -> projects", true);

  await navigate(`${base}/admin/projects`);
  await clickSelector('a[href^="/admin/projects/"]');
  await waitPath(/^\/admin\/projects\/[a-z0-9]{8}$/, "project card for global back");
  await clickLinkByText("← Назад", "/admin");
  await waitPath(/^\/admin\/projects$/, "global back");
  record("nav: project card -> global back -> projects", true);

  await navigate(`${base}/admin/modules`);
  await clickSelector('a[href^="/admin/modules/"]');
  await waitPath(/^\/admin\/modules\/[^/]+$/, "module detail");
  await clickLinkByText("← Назад", "/admin/modules");
  await waitPath(/^\/admin\/modules$/, "back to modules");
  record("nav: modules -> module -> back -> modules", true);

  await navigate(`${base}/admin/rules`);
  await clickSelector('a[href="/admin/rules/diagnostics"]');
  await waitPath(/^\/admin\/rules\/diagnostics$/, "rules diagnostics");
  await clickLinkByText("← Назад", "/admin/rules");
  await waitPath(/^\/admin\/rules$/, "back to rules");
  record("nav: rules -> diagnostics -> back -> rules", true);

  await navigate(`${base}/admin/calculations`);
  await clickSelector('a[href^="/admin/calculations/"]');
  await waitPath(/^\/admin\/calculations\/[a-z0-9]{8}$/, "inspector detail");
  await clickLinkByText("← Назад", "/admin/calculations");
  await waitPath(/^\/admin\/calculations$/, "back to calculations");
  record("nav: calculations -> inspector -> back -> calculations", true);

  await navigate(`${base}/admin/calculations/${projectId}`);
  await clickSelector(`a[href="/admin/rules/diagnostics/${projectId}"]`);
  await waitPath(
    new RegExp(`^/admin/rules/diagnostics/${projectId}$`),
    "project diagnostics from inspector",
  );
  await clickLinkByText("← Назад", "/admin/rules/diagnostics");
  await waitPath(
    new RegExp(`^/admin/calculations/${projectId}$`),
    "back to inspector",
  );
  record("nav: inspector -> diagnostics project -> back -> inspector", true);

  await navigate(`${base}/admin/rules/diagnostics`);
  await clickSelector('a[href^="/admin/rules/diagnostics/"]');
  await waitPath(
    /^\/admin\/rules\/diagnostics\/[^/]+$/,
    "project diagnostics from list",
  );
  await clickLinkByText("← Назад", "/admin/rules/diagnostics");
  await waitPath(/^\/admin\/rules\/diagnostics$/, "back to diagnostics list");
  record("nav: diagnostics list -> project -> back -> diagnostics list", true);

  await navigate(`${base}/admin/prices/materials?category=ldsp`);
  await waitFor(
    async () => Boolean(await evaluate("Boolean(document.querySelector('.notice-warning'))")),
    15000,
    "materials warning",
  );
  const warningLayout = await evaluate(`(() => {
    const notice = document.querySelector(".notice-warning");
    const text = notice?.firstElementChild;
    const button = notice?.querySelector("button");
    if (!text || !button) return null;
    const t = text.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    const overlap = !(
      b.left >= t.right ||
      b.right <= t.left ||
      b.top >= t.bottom ||
      b.bottom <= t.top
    );
    return { overlap, textBottom: Math.round(t.bottom), buttonTop: Math.round(b.top) };
  })()`);
  record(
    "nav: materials warning and button do not overlap",
    Boolean(warningLayout && !warningLayout.overlap),
    warningLayout ? JSON.stringify(warningLayout) : "layout not found",
  );

  const versions = await api("GET", "/api/admin/pricing-versions");
  const publishedVersion = (versions.json?.data ?? []).find(
    (version) => version.status === "published",
  );
  const existingDraft = (versions.json?.data ?? []).find(
    (version) => version.status === "draft",
  );
  if (!existingDraft && publishedVersion) {
    const created = await api("POST", "/api/admin/pricing-versions", {
      fromVersionId: publishedVersion.id,
    });
    record(
      "nav: materials draft created",
      created.status === 201,
      String(created.status),
    );
  }

  await navigate(`${base}/admin/prices/materials?category=ldsp`);
  await waitFor(
    async () =>
      (await evaluate("document.body.innerText"))
        .toLowerCase()
        .includes("корпус 16 мм"),
    30000,
    "materials page",
  );
  const materialsText = await evaluate("document.body.innerText");
  record(
    "nav: materials page shows all LDSP variants",
    materialsText.includes("Материалы") &&
      materialsText.toLowerCase().includes("корпус 16 мм") &&
      materialsText.toLowerCase().includes("фасады 16 мм") &&
      !materialsText.includes("Чтобы менять цены материалов"),
  );
  const materialPrices = await evaluate(
    `[...document.querySelectorAll('input[aria-label^="Цена "]')].slice(0, 4).map((input) => input.value)`,
  );
  record(
    "nav: materials prices populated",
    materialPrices.length > 0 && materialPrices.every((value) => value !== ""),
    materialPrices.join(", "),
  );
  const firstPriceSelector = 'input[aria-label^="Цена "]';
  await setInputValue(firstPriceSelector, "6000");
  await waitFor(
    async () =>
      Boolean(
        await evaluate(`Boolean([...document.querySelectorAll("button")].find(
          (button) => button.textContent.includes("Сохранить изменения") && !button.disabled,
        ))`),
      ),
    15000,
    "materials save enabled",
  );
  await clickButtonByText("Сохранить изменения");
  await waitFor(
    async () => (await evaluate("document.body.innerText")).includes("Сохранено"),
    15000,
    "materials save",
  );
  record("nav: materials price saved", true);
  await navigate(`${base}/admin/prices/materials?category=ldsp`);
  await waitFor(
    async () =>
      (await evaluate(
        `document.querySelector('input[aria-label^="Цена "]')?.value`,
      )) === "6000",
    15000,
    "materials price persisted",
  );
  record("nav: materials price persisted after reload", true);

  await navigate(`${base}/admin/hardware`);
  await waitFor(
    async () =>
      (await evaluate("document.body.innerText")).includes("Фурнитура и крепёж"),
    30000,
    "hardware page",
  );
  const hardwareText = await evaluate("document.body.innerText");
  record(
    "nav: hardware has price workspace tabs",
    hardwareText.includes("Материалы") &&
      hardwareText.includes("Освещение") &&
      hardwareText.includes("Работы и правила"),
  );

  await navigate(`${base}/admin/lighting`);
  await waitFor(
    async () => (await evaluate("document.body.innerText")).includes("Освещение"),
    30000,
    "lighting page",
  );
  record(
    "nav: lighting has price workspace tabs",
    (await evaluate("document.body.innerText")).includes("Фурнитура и крепёж"),
  );

  await navigate(`${base}/admin/production`);
  await waitFor(
    async () =>
      (await evaluate("document.body.innerText")).includes("Состав модулей"),
    30000,
    "production page",
  );
  const productionText = await evaluate("document.body.innerText");
  record(
    "nav: production keeps works/rules, no seed price tables",
    productionText.includes("Работы и правила") &&
      productionText.includes("Правила расчёта") &&
      !productionText.includes("Старт"),
  );

  await navigate(`${base}/admin/prices`);
  await waitFor(
    async () =>
      (await evaluate("document.body.innerText")).includes("Версии и публикация"),
    30000,
    "versions page",
  );
  const versionsText = await evaluate("document.body.innerText");
  record(
    "nav: versions page has no rate table",
    versionsText.toLowerCase().includes("diff: опубликованная") &&
      !versionsText.includes("Ставки прайса") &&
      !versionsText.includes("Массовое изменение"),
  );

  await navigate(`${base}/admin/materials`);
  await waitPath(/^\/admin\/prices\/materials$/, "legacy materials redirect");
  record("nav: legacy /admin/materials redirects", true);

  await navigate(`${base}/configurator/kitchen`);
  await clickButtonByText("Столешница, цоколь и свет");
  await waitFor(
    async () =>
      (await evaluate("document.body.innerText")).includes("Цоколь"),
    30000,
    "configurator plinth",
  );
  const configuratorText = await evaluate("document.body.innerText");
  record(
    "nav: plinth configurator uses body/facade colors",
    configuratorText.includes("в цвет корпуса") &&
      configuratorText.includes("в цвет фасадов") &&
      !configuratorText.includes("Эмаль матовая"),
  );
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Log.enable");

  if (onlyNoPrice) {
    const noPriceBase = process.env.SMOKE_NO_PRICE_BASE_URL;
    if (!noPriceBase) throw new Error("SMOKE_NO_PRICE_BASE_URL is required");
    await send("Network.clearBrowserCookies");
    await navigate(`${noPriceBase}/configurator/kitchen`);
    await sleep(2500);
    const text = await evaluate("document.body.innerText");
    record("no-price page loads", text.length > 0);
    record("no-price no calculated breakdown", !text.includes("Итого до скидки"));
    record("no-price no fabricated total", !/Ориентировочно\s+\d/.test(text));
    const apiResult = await evaluate(`(async () => {
      const response = await fetch('/api/calculation-inputs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation: 'preview', config: ${JSON.stringify(KITCHEN_CONFIG)} }),
      });
      let json = null; try { json = await response.json(); } catch {}
      return { status: response.status, codes: (json?.issues ?? []).map((issue) => issue.code) };
    })()`);
    record("no-price API 422", apiResult.status === 422, String(apiResult.status));
    record(
      "no-price version unavailable",
      apiResult.codes.includes("ENGINE_CONTRACT_PRICE_VERSION_UNAVAILABLE"),
      apiResult.codes.join(","),
    );
    record("no-price no js errors", jsErrors.length === 0, jsErrors.slice(0, 2).join(" | "));
    const failedNoPrice = results.filter((item) => !item.ok);
    console.log(`\n${results.length - failedNoPrice.length}/${results.length} no-price checks passed`);
    ws.close();
    process.exit(failedNoPrice.length ? 1 : 0);
  }

  if (onlyNav) {
    await login("admin", adminPass);
    await runNavigationChecks();
    const failedNav = results.filter((item) => !item.ok);
    console.log(
      `\n${results.length - failedNav.length}/${results.length} navigation checks passed`,
    );
    ws.close();
    process.exit(failedNav.length ? 1 : 0);
  }

  // Unauthenticated
  await send("Network.clearBrowserCookies");
  await navigate(`${base}/admin`);
  const unauthUrl = await currentUrl();
  record("admin unauth redirect", !unauthUrl.startsWith(`${base}/admin`), unauthUrl);
  await navigate(`${base}/`);
  const unauthApi = await api("GET", "/api/admin/parameters");
  record("admin api unauth 401", unauthApi.status === 401, String(unauthApi.status));

  // Viewer
  await login("viewer", viewerPass);
  const viewerVersions = await api("GET", "/api/admin/pricing-versions");
  record("viewer read versions", viewerVersions.status === 200, String(viewerVersions.status));
  const published = (viewerVersions.json?.data ?? []).find((v) => v.status === "published");
  const viewerCreate = published
    ? await api("POST", "/api/admin/pricing-versions", { fromVersionId: published.id })
    : { status: 0 };
  record("viewer cannot write", viewerCreate.status === 403, String(viewerCreate.status));
  const viewerLogout = await logout();
  record("viewer logout revokes app session", viewerLogout.apiStatus === 401, String(viewerLogout.apiStatus));
  await navigate(`${base}/admin`);
  const afterLogoutUrl = await currentUrl();
  record("admin redirect after logout", !afterLogoutUrl.startsWith(`${base}/admin`), afterLogoutUrl);

  // Admin
  await login("admin", adminPass);
  const adminVersions = await api("GET", "/api/admin/pricing-versions");
  const published2 = (adminVersions.json?.data ?? []).find((v) => v.status === "published");
  let draft = (adminVersions.json?.data ?? []).find((v) => v.status === "draft");
  if (!draft && published2) {
    const created = await api("POST", "/api/admin/pricing-versions", { fromVersionId: published2.id });
    record("admin creates draft", created.status === 201, String(created.status));
    const after = await api("GET", "/api/admin/pricing-versions");
    draft = (after.json?.data ?? []).find((v) => v.status === "draft");
  } else {
    record("admin creates draft", Boolean(draft), "existing draft");
  }
  if (draft) {
    const adminPublish = await api("POST", `/api/admin/pricing-versions/${draft.id}/publish`, {
      confirmed: true,
      expectedVersion: draft.createdAt,
    });
    record("admin without price.publish cannot publish", adminPublish.status === 403, String(adminPublish.status));
  } else {
    record("admin without price.publish cannot publish", false, "no draft");
  }
  await logout();

  // Publisher
  await login("publisher", publisherPass);
  const publisherVersions = await api("GET", "/api/admin/pricing-versions");
  const publisherDraft = (publisherVersions.json?.data ?? []).find((v) => v.status === "draft");
  if (publisherDraft) {
    const publish = await api("POST", `/api/admin/pricing-versions/${publisherDraft.id}/publish`, {
      confirmed: true,
      expectedVersion: publisherDraft.createdAt,
    });
    record("publisher publishes", publish.status === 200, String(publish.status));
  } else {
    record("publisher publishes", false, "no draft");
  }
  // Composition Admin E2E (real OIDC/RBAC; isolated temp DB)
  await logout();
  await login("admin", adminPass);
  let compositionList = await api("GET", "/api/admin/compositions");
  record(
    "composition list read",
    compositionList.status === 200,
    String(compositionList.status),
  );
  let compositions = compositionList.json?.data ?? [];
  if (compositions.length === 0) {
    const imported = await api("POST", "/api/admin/compositions/import");
    record(
      "composition import draft",
      imported.status === 201 || imported.status === 200,
      String(imported.status),
    );
    compositionList = await api("GET", "/api/admin/compositions");
    compositions = compositionList.json?.data ?? [];
  }
  let compositionDraft = compositions.find((item) => item.status === "draft");
  record("composition draft readable", Boolean(compositionDraft), compositionDraft?.id ?? "none");

  if (compositionDraft) {
    const adminPublish = await api(
      "POST",
      `/api/admin/compositions/${compositionDraft.id}/publish`,
      {
        expectedVersion: compositionDraft.version,
        expectedStateVersion: `${compositionDraft.id}@${compositionDraft.version}`,
        confirmed: true,
        operationId: "smoke-composition-admin-publish",
      },
    );
    record(
      "composition admin without price.publish cannot publish",
      adminPublish.status === 403,
      String(adminPublish.status),
    );

    await logout();
    await login("publisher", publisherPass);
    const preliminaryPublish = await api(
      "POST",
      `/api/admin/compositions/${compositionDraft.id}/publish`,
      {
        expectedVersion: compositionDraft.version,
        expectedStateVersion: `${compositionDraft.id}@${compositionDraft.version}`,
        confirmed: true,
        operationId: "smoke-composition-preliminary",
      },
    );
    record(
      "composition preliminary publish blocked",
      preliminaryPublish.status === 422 || preliminaryPublish.status === 409,
      String(preliminaryPublish.status),
    );

    await logout();
    await login("admin", adminPass);
    const datasheet = await api(
      "PATCH",
      `/api/admin/compositions/${compositionDraft.id}`,
      {
        expectedVersion: compositionDraft.version,
        lines: compositionDraft.lines.map((line) => ({
          ...line,
          source: "datasheet",
          confirmation: undefined,
        })),
      },
    );
    record(
      "composition draft edit",
      datasheet.status === 200,
      String(datasheet.status),
    );
    const updatedDraft = datasheet.json?.data;
    if (updatedDraft) {
      const validate = await api(
        "GET",
        `/api/admin/compositions/${updatedDraft.id}/validate`,
      );
      record(
        "composition validate",
        validate.status === 200 && validate.json?.data?.ok === true,
        JSON.stringify(validate.json?.data?.errors ?? []).slice(0, 200),
      );
      await logout();
      await login("publisher", publisherPass);
      const publish = await api(
        "POST",
        `/api/admin/compositions/${updatedDraft.id}/publish`,
        {
          expectedVersion: updatedDraft.version,
          expectedStateVersion: `${updatedDraft.id}@${updatedDraft.version}`,
          confirmed: true,
          operationId: "smoke-composition-publish",
        },
      );
      record(
        "composition publisher publishes",
        publish.status === 200,
        String(publish.status),
      );
      const published = publish.json?.data;
      if (published) {
        const approve = await api(
          "POST",
          `/api/admin/compositions/${published.id}/production-approval`,
          {
            expectedVersion: published.version,
            confirmed: true,
          },
        );
        record(
          "composition production gate",
          approve.status === 200 && approve.json?.data?.production?.status === "approved",
          String(approve.status),
        );
      }

      await logout();
      await login("admin", adminPass);
      const nextDraftResponse = await api(
        "POST",
        "/api/admin/compositions",
        published ? { sourceVersionId: published.id } : {},
      );
      record(
        "composition create next draft",
        nextDraftResponse.status === 201,
        String(nextDraftResponse.status),
      );
      const nextDraft = nextDraftResponse.json?.data;
      if (nextDraft) {
        await logout();
        await login("publisher", publisherPass);
        const confirmLine = await api(
          "POST",
          `/api/admin/compositions/${nextDraft.id}/confirm`,
          {
            expectedVersion: nextDraft.version,
            lineId: nextDraft.lines[0].id,
            reference: "smoke-owner-confirmation",
            confirmed: true,
          },
        );
        record(
          "composition owner confirmation",
          confirmLine.status === 200,
          String(confirmLine.status),
        );
        const stalePublish = await api(
          "POST",
          `/api/admin/compositions/${nextDraft.id}/publish`,
          {
            expectedVersion: nextDraft.version,
            expectedStateVersion: `${nextDraft.id}@${nextDraft.version}`,
            confirmed: true,
            operationId: "smoke-composition-stale",
          },
        );
        record(
          "composition stale publish blocked",
          stalePublish.status === 409,
          String(stalePublish.status),
        );

        await navigate(`${base}/admin/modules/base`);
        await waitFor(
          async () => (await evaluate("document.body.innerText")).includes("Сохранить draft"),
          10000,
          "composition editor",
        );
        const dirtyResult = await evaluate(`(() => {
          const input = document.querySelector('input[type="number"]');
          if (!input) return "no-input";
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
          setter.call(input, "777");
          input.dispatchEvent(new Event("input", { bubbles: true }));
          const buttons = [...document.querySelectorAll("button")];
          const publish = buttons.find((button) => /Опубликовать/.test(button.textContent || ""));
          if (!publish) return "no-publish-button";
          publish.click();
          return "clicked";
        })()`);
        await sleep(800);
        const dirtyText = await evaluate("document.body.innerText");
        record(
          "composition dirty publish blocked",
          dirtyResult === "clicked" && dirtyText.includes("Сначала сохраните draft"),
          `${dirtyResult}; message=${dirtyText.includes("Сначала сохраните draft")}`,
        );
        record(
          "composition production gate visible",
          dirtyText.includes("Production Gate") || dirtyText.includes("production"),
          "page marker",
        );
      }

      await logout();
      await login("viewer", viewerPass);
      const viewerList = await api("GET", "/api/admin/compositions");
      record(
        "composition viewer read",
        viewerList.status === 200,
        String(viewerList.status),
      );
      if (nextDraft) {
        const viewerPatch = await api(
          "PATCH",
          `/api/admin/compositions/${nextDraft.id}`,
          { expectedVersion: nextDraft.version, notes: "viewer" },
        );
        record(
          "composition viewer cannot edit",
          viewerPatch.status === 403,
          String(viewerPatch.status),
        );
      }
    }
  }

  const audit = await api("GET", "/api/admin/audit-log");
  const denied = (audit.json?.data ?? []).some((event) => event.result === "denied");
  record("denied operation audited", denied, denied ? "found" : "missing");

  // Admin pages
  for (const [path, marker] of [
    ["/admin", "Calculation Admin"],
    ["/admin/prices", "Цены"],
    ["/admin/projects", "пересчёт"],
    ["/admin/modules", "Мебельные модули"],
    ["/admin/modules/base", "Управляемый состав"],
  ]) {
    await navigate(`${base}${path}`);
    const text = await evaluate("document.body.innerText");
    record(`page ${path}`, text.toLowerCase().includes(marker.toLowerCase()), `status ok, marker=${marker}`);
  }
  await logout();

  // Public calculator
  jsErrors.length = 0;
  for (const path of ["/", "/configurator/kitchen", "/configurator/wardrobe"]) {
    await navigate(`${base}${path}`);
    await sleep(2500);
    const text = await evaluate("document.body.innerText");
    record(`public ${path}`, text.includes("₽"), `price text=${text.includes("₽")}`);
  }
  record("public js errors", jsErrors.length === 0, jsErrors.slice(0, 2).join(" | "));

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
  if (failed.length) process.exitCode = 1;
} catch (error) {
  console.error("BROWSER SMOKE ERROR:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  try {
    ws.close();
  } catch {}
}
