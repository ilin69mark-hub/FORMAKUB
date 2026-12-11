import { describe, expect, it } from "vitest";

import { formatDate, formatDateTime } from "./date";

describe("admin date format (Europe/Moscow)", () => {
  it("форматирует дату и время по-европейски", () => {
    expect(formatDateTime("2026-12-05T11:30:00.000Z")).toBe("05.12.2026 14:30");
    expect(formatDate("2026-12-05T11:30:00.000Z")).toBe("05.12.2026");
  });

  it("не падает на пустых и некорректных значениях", () => {
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("not-a-date");
  });
});
