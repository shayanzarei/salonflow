import { describe, expect, it } from "vitest";
import { isDemoSlotInPast, meetingProviderLabel } from "@/lib/demo-slots";

describe("isDemoSlotInPast (BW-06)", () => {
  it("rejects a slot earlier today with the 1h lead buffer", () => {
    // 2026-12-07 15:00 Amsterdam = 14:00Z
    const now = new Date("2026-12-07T14:00:00Z");
    expect(isDemoSlotInPast("2026-12-07", "09:00", now)).toBe(true);
    expect(isDemoSlotInPast("2026-12-07", "14:30", now)).toBe(true);
    // 16:00 Amsterdam = 15:00Z; now+1h = 15:00Z → not strictly past
    expect(isDemoSlotInPast("2026-12-07", "16:00", now)).toBe(false);
  });

  it("allows a future day slot", () => {
    const now = new Date("2026-12-07T14:00:00Z");
    expect(isDemoSlotInPast("2026-12-08", "09:00", now)).toBe(false);
  });
});

describe("meetingProviderLabel", () => {
  it("labels Jitsi links", () => {
    expect(meetingProviderLabel("https://meet.jit.si/solohub-demo-x")).toMatch(
      /Jitsi/i
    );
  });
});
