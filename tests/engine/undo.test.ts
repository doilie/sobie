import { describe, expect, it } from "vitest";
import { isWithinUndoWindow } from "@/lib/engine/undo";

// Constitution IV: "Undo is offered only right after the action" - logSpend/addMoney's toast
// carries a server-side undo token valid ~10s (contracts/server-actions.md).
describe("isWithinUndoWindow (constitution IV)", () => {
  it("is true right after the action", () => {
    const createdAt = new Date("2026-12-31T00:00:00.000Z");
    const now = new Date("2026-12-31T00:00:05.000Z");
    expect(isWithinUndoWindow(createdAt, now)).toBe(true);
  });

  it("is true exactly at the 10s boundary", () => {
    const createdAt = new Date("2026-12-31T00:00:00.000Z");
    const now = new Date("2026-12-31T00:00:10.000Z");
    expect(isWithinUndoWindow(createdAt, now)).toBe(true);
  });

  it("is false just past the 10s boundary", () => {
    const createdAt = new Date("2026-12-31T00:00:00.000Z");
    const now = new Date("2026-12-31T00:00:10.001Z");
    expect(isWithinUndoWindow(createdAt, now)).toBe(false);
  });

  it("is false well after the action", () => {
    const createdAt = new Date("2026-12-31T00:00:00.000Z");
    const now = new Date("2026-12-31T00:05:00.000Z");
    expect(isWithinUndoWindow(createdAt, now)).toBe(false);
  });
});
