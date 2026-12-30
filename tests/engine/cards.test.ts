import { describe, expect, it } from "vitest";
import { clampCutoff, statementFor, statementStatus, type Card } from "@/lib/engine/cards";

describe("clampCutoff (CC-1)", () => {
  it("returns the exact day for a normal month", () => {
    expect(clampCutoff(18, 2026, 12)).toBe("2026-12-18");
  });

  it("clamps a 31st cut-off to February's last day in a non-leap year", () => {
    expect(clampCutoff(31, 2027, 2)).toBe("2027-02-28");
  });

  it("clamps a 31st cut-off to February's last day in a leap year", () => {
    expect(clampCutoff(31, 2028, 2)).toBe("2028-02-29");
  });

  it("clamps a 30th cut-off in February to the 28th/29th", () => {
    expect(clampCutoff(30, 2027, 2)).toBe("2027-02-28");
  });

  it("does not clamp a 31st cut-off in a 31-day month", () => {
    expect(clampCutoff(31, 2027, 1)).toBe("2027-01-31");
  });
});

describe("statementFor (CC-1)", () => {
  const miles: Card = { id: "card-1", cutoffDay: 18, dueOffsetDays: 20 };

  it("assigns a charge after the cut-off to next month's statement", () => {
    expect(statementFor(miles, "2026-12-20")).toEqual({ cutoffOn: "2027-01-18" });
  });

  it("assigns a charge on the cut-off day itself to this statement", () => {
    expect(statementFor(miles, "2026-12-18")).toEqual({ cutoffOn: "2026-12-18" });
  });

  it("assigns a charge before the cut-off to this month's statement", () => {
    expect(statementFor(miles, "2026-12-01")).toEqual({ cutoffOn: "2026-12-18" });
  });

  it("rolls over the year boundary", () => {
    expect(statementFor(miles, "2026-12-19")).toEqual({ cutoffOn: "2027-01-18" });
  });

  it("clamps when the charge's own month has a shorter cut-off", () => {
    const card: Card = { id: "card-2", cutoffDay: 31, dueOffsetDays: 0 };
    expect(statementFor(card, "2027-02-20")).toEqual({ cutoffOn: "2027-02-28" });
  });
});

describe("statementStatus (CC-6)", () => {
  const miles: Card = { id: "card-1", cutoffDay: 18, dueOffsetDays: 20 };

  it("is billed once today is past the cut-off", () => {
    expect(statementStatus(miles, "2026-12-18", "2026-12-19")).toBe("billed");
  });

  it("is building_up on the cut-off day itself", () => {
    expect(statementStatus(miles, "2026-12-18", "2026-12-18")).toBe("building_up");
  });

  it("is building_up before the cut-off", () => {
    expect(statementStatus(miles, "2027-01-18", "2026-12-20")).toBe("building_up");
  });
});
