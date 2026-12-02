import { describe, expect, it } from "vitest";

import { canBorrow, computeFine, daysLeft } from "@/lib/library-rules";

const due = new Date("2026-12-01T10:00:00Z");

describe("library rules", () => {
  it("charges no fine when returned on time", () => {
    expect(computeFine(due, new Date("2026-12-01T09:00:00Z"))).toBe(0);
  });
  it("charges ₹5 per started late day", () => {
    expect(computeFine(due, new Date("2026-12-01T11:00:00Z"))).toBe(5);
    expect(computeFine(due, new Date("2026-12-04T10:00:00Z"))).toBe(15);
  });
  it("blocks a 4th active loan", () => {
    expect(canBorrow(2, 1)).toBe(true);
    expect(canBorrow(3, 1)).toBe(false);
  });
  it("blocks borrowing when no copies are left", () => {
    expect(canBorrow(0, 0)).toBe(false);
  });
  it("counts days left until due", () => {
    expect(daysLeft(due, new Date("2026-11-27T10:00:00Z"))).toBe(4);
    expect(daysLeft(due, new Date("2026-12-03T10:00:00Z"))).toBe(-2);
  });
});
