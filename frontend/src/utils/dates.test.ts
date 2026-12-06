import { describe, expect, it } from "vitest";
import { parseBackendDate, toLocalDateIso } from "./dates";

describe("backend date parsing", () => {
  it("preserves date-only values in the local calendar", () => {
    const parsed = parseBackendDate("2026-09-07");

    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(8);
    expect(parsed?.getDate()).toBe(7);
  });

  it("normalizes backend date values without shifting the day", () => {
    expect(toLocalDateIso("2026-02-28")).toBe("2026-02-28");
    expect(toLocalDateIso("2026-04-01T00:00:00Z")).toBe("2026-04-01");
    expect(toLocalDateIso("2026-04-01T00:00:00.000Z")).toBe("2026-04-01");
  });

  it("parses UTC midnight ISO strings without shifting back a day or month", () => {
    const parsed = parseBackendDate("2026-04-01T00:00:00Z");

    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(3);
    expect(parsed?.getDate()).toBe(1);
  });
});
