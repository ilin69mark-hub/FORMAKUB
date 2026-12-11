import { describe, expect, it } from "vitest";

import {
  formatNextActionAt,
  getActionBucket,
  isLeadActionOverdue,
  parseNextActionAt,
} from "./schedule";

describe("parseNextActionAt", () => {
  it("date-only — 09:00 Europe/Moscow", () => {
    expect(parseNextActionAt("2026-12-05")?.toISOString()).toBe(
      "2026-12-05T06:00:00.000Z",
    );
  });

  it("naive datetime — Europe/Moscow", () => {
    expect(parseNextActionAt("2026-12-05T14:30")?.toISOString()).toBe(
      "2026-12-05T11:30:00.000Z",
    );
    expect(parseNextActionAt("2026-12-05 14:30:15")?.toISOString()).toBe(
      "2026-12-05T11:30:15.000Z",
    );
  });

  it("absolute ISO with timezone", () => {
    expect(parseNextActionAt("2026-12-05T14:30:00+03:00")?.toISOString()).toBe(
      "2026-12-05T11:30:00.000Z",
    );
  });

  it("invalid values → null", () => {
    expect(parseNextActionAt("2026-02-31")).toBeNull();
    expect(parseNextActionAt("не дата")).toBeNull();
    expect(parseNextActionAt("")).toBeNull();
    expect(parseNextActionAt(null)).toBeNull();
  });
});

describe("getActionBucket", () => {
  const now = new Date("2026-12-05T09:00:00.000Z"); // 12:00 МСК

  it("past → overdue", () => {
    expect(getActionBucket({ status: "new", nextActionAt: "2026-12-05T11:00" }, now)).toBe(
      "overdue",
    );
  });

  it("later today → today", () => {
    expect(getActionBucket({ status: "new", nextActionAt: "2026-12-05T23:00" }, now)).toBe(
      "today",
    );
  });

  it("within 7 days → soon", () => {
    expect(getActionBucket({ status: "new", nextActionAt: "2026-12-08T10:00" }, now)).toBe(
      "soon",
    );
  });

  it("beyond 7 days → null", () => {
    expect(getActionBucket({ status: "new", nextActionAt: "2026-12-20" }, now)).toBeNull();
  });

  it("terminal statuses are ignored", () => {
    for (const status of ["completed", "lost", "spam"] as const) {
      expect(
        getActionBucket({ status, nextActionAt: "2026-12-01T10:00" }, now),
      ).toBeNull();
    }
  });

  it("date-only becomes overdue after 09:00 МСК", () => {
    expect(
      getActionBucket({ status: "new", nextActionAt: "2026-12-05" }, new Date("2026-12-05T05:00:00Z")),
    ).toBe("today");
    expect(
      getActionBucket({ status: "new", nextActionAt: "2026-12-05" }, new Date("2026-12-05T07:00:00Z")),
    ).toBe("overdue");
  });

  it("isLeadActionOverdue reflects bucket", () => {
    expect(
      isLeadActionOverdue({ status: "new", nextActionAt: "2026-12-05T11:00" }, now),
    ).toBe(true);
    expect(
      isLeadActionOverdue({ status: "new", nextActionAt: "2026-12-05T23:00" }, now),
    ).toBe(false);
  });
});

describe("formatNextActionAt", () => {
  it("formats Moscow time", () => {
    const text = formatNextActionAt("2026-12-05");
    expect(text).toContain("05.12.2026");
    expect(text).toContain("09:00");
  });

  it("keeps invalid text as-is", () => {
    expect(formatNextActionAt("—")).toBe("—");
  });
});
