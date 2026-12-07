import {
  clientStanding,
  historyStatus,
  isNextAppointment,
  isVisit,
  signedCalendarDaysAgo,
} from "@/lib/client-stats";
import { describe, expect, it } from "vitest";

const zone = "Europe/Amsterdam";
const now = new Date("2026-12-07T21:00:00.000Z");

describe("visit and next appointment", () => {
  it("does not count a future confirmed booking as a visit", () => {
    const start = new Date("2026-12-10T08:00:00.000Z");
    const end = new Date("2026-12-10T09:00:00.000Z");
    expect(isVisit("confirmed", end, now)).toBe(false);
    expect(isNextAppointment("confirmed", start, now)).toBe(true);
    expect(
      historyStatus({ status: "confirmed", bookingStartUtc: start, bookingEndUtc: end, now })
    ).toBe("upcoming");
  });

  it("counts a past confirmed booking as a visit and ignores cancelled ones", () => {
    const start = new Date("2026-12-01T08:00:00.000Z");
    const end = new Date("2026-12-01T09:00:00.000Z");
    expect(isVisit("confirmed", end, now)).toBe(true);
    expect(isVisit("cancelled", end, now)).toBe(false);
    expect(isVisit("completed", end, now)).toBe(true);
    expect(isNextAppointment("pending", start, now)).toBe(false);
  });

  it("never reports a negative day count for a future instant", () => {
    const future = new Date("2026-12-10T08:00:00.000Z");
    expect(signedCalendarDaysAgo(future, zone, now)).toBeLessThan(0);
    const past = new Date("2026-12-05T08:00:00.000Z");
    expect(signedCalendarDaysAgo(past, zone, now)).toBeGreaterThan(0);
  });
});

describe("client standing", () => {
  it("calls a client with only a future booking New", () => {
    expect(
      clientStanding({ visits: 0, totalSpent: 55, lastVisit: null, zone, now })
    ).toBe("New");
  });

  it("marks 60 salon-local days since the last visit as At risk", () => {
    const lastVisit = new Date("2026-10-08T08:00:00.000Z");
    expect(signedCalendarDaysAgo(lastVisit, zone, now)).toBeGreaterThanOrEqual(60);
    expect(
      clientStanding({ visits: 2, totalSpent: 80, lastVisit, zone, now })
    ).toBe("At Risk");
  });
});
