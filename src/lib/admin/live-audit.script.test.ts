import { describe, expect, it } from "vitest";

import {
  defaultKitchen,
  makeKitchenModule,
  normalizeKitchen,
} from "@/lib/configurator/defaults";

/**
 * Live-аудит цен через HTTP. Запуск:
 * FORMAKUB_LIVE_AUDIT=1 npx vitest run src/lib/admin/live-audit.script.test.ts
 */
const enabled = process.env.FORMAKUB_LIVE_AUDIT === "1";
const BASE = process.env.FORMAKUB_BASE_URL ?? "http://localhost:3000";

interface PriceLine {
  label: string;
  amount: number;
  detail?: string;
}

interface Price {
  total: number;
  subtotal: number;
  discount: number;
  materialsCost: number;
  worksCost: number;
  marginAmount: number;
  marginPercent: number;
  baseCost: number;
  minOrderApplied: boolean;
  lines: PriceLine[];
}

async function calculate(config: unknown): Promise<{ status: number; price: Price }> {
  const response = await fetch(`${BASE}/api/calculation-inputs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation: "create", config }),
  });
  const body = (await response.json()) as { ok: boolean; price: Price; issues?: unknown };
  if (!response.ok || !body.ok) {
    throw new Error(`${response.status}: ${JSON.stringify(body.issues ?? body)}`);
  }
  return { status: response.status, price: body.price };
}

function configFor(type: string) {
  const patch =
    type === "bottle"
      ? { width: 20 }
      : type === "corner" || type === "wallCorner"
        ? { width: 90 }
        : {};
  return normalizeKitchen({
    ...defaultKitchen(),
    modules: [makeKitchenModule(type as never, { id: `audit-${type}`, ...patch })],
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

describe.skipIf(!enabled)("live pricing audit", () => {
  it("9 модулей: 200, маржа 30 % только на материалы, без основы/минимума", async () => {
    const types = [
      "base",
      "sink",
      "hob",
      "hobOven",
      "drawers",
      "bottle",
      "wall",
      "tall",
      "corner",
      "wallCorner",
    ];
    const rows: Array<Record<string, number | string>> = [];

    for (const type of types) {
      const { status, price } = await calculate(configFor(type));
      expect(status, type).toBe(200);
      expect(price.materialsCost, type).toBeGreaterThan(0);
      expect(price.worksCost, type).toBeGreaterThan(0);
      expect(price.marginPercent, type).toBe(30);
      expect(
        Math.abs(price.marginAmount - price.materialsCost * 0.3),
        `${type} margin`,
      ).toBeLessThanOrEqual(1.5);
      expect(
        Math.abs(
          price.subtotal - (price.materialsCost + price.worksCost + price.marginAmount),
        ),
        `${type} subtotal`,
      ).toBeLessThanOrEqual(100);
      expect(price.total, type).toBe(Math.max(0, price.subtotal - price.discount));
      expect(price.baseCost, type).toBe(0);
      expect(price.minOrderApplied, type).toBe(false);
      expect(price.lines.length, type).toBeGreaterThan(5);

      const labels = price.lines.map((line) => line.label).join(" | ");
      expect(labels, `${type} основа проекта`).not.toContain("Основа проекта");
      expect(labels, `${type} корпус`).toContain("Корпус");
      expect(labels, `${type} работы`).toContain("Работы");
      expect(labels, `${type} маржа`).toContain("Маржа");

      rows.push({
        type,
        total: price.total,
        materials: price.materialsCost,
        works: price.worksCost,
        margin: price.marginAmount,
      });
    }

    console.log(JSON.stringify(rows));
  }, 120_000);

  it("сохранение проекта и лид проходят на v2", async () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("base", { id: "audit-b1", width: 60 }),
        makeKitchenModule("base", { id: "audit-b2", width: 40 }),
      ],
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const projectResponse = await fetch(`${BASE}/api/projects`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `audit-${Date.now()}`,
      },
      body: JSON.stringify({ config }),
    });
    expect(projectResponse.status).toBe(201);
    const project = (await projectResponse.json()) as {
      id: string;
      total: number;
      revisionId: string;
    };
    expect(project.total).toBeGreaterThan(0);

    const leadResponse = await fetch(`${BASE}/api/leads`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        revisionId: project.revisionId,
        interest: "kitchen",
        source: "live-audit",
        customer: {
          name: "Аудит цен",
          contact: "+7 900 000-00-01",
          preferredContact: "phone",
          consent: true,
          comment: "автоматический live-аудит v2",
        },
      }),
    });
    expect(leadResponse.status).toBe(201);
  }, 60_000);
});
