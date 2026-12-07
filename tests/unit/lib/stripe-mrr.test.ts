import { describe, expect, it } from "vitest";
import { monthlyRecurringCents } from "@/lib/stripe-mrr";

describe("monthlyRecurringCents", () => {
  it("keeps a monthly EUR price and spreads an annual price over 12 months", () => {
    expect(
      monthlyRecurringCents({
        unitAmount: 2900,
        currency: "eur",
        interval: "month",
        quantity: 1,
      })
    ).toBe(2900);
    expect(
      monthlyRecurringCents({
        unitAmount: 24000,
        currency: "eur",
        interval: "year",
        quantity: 1,
      })
    ).toBe(2000);
  });

  it("ignores missing amounts and non-EUR prices", () => {
    expect(
      monthlyRecurringCents({
        unitAmount: null,
        currency: "eur",
        interval: "month",
      })
    ).toBe(0);
    expect(
      monthlyRecurringCents({
        unitAmount: 2900,
        currency: "usd",
        interval: "month",
      })
    ).toBe(0);
  });
});
