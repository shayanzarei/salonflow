/**
 * Convert one Stripe price into a monthly amount in cents.
 * Annual prices are divided by 12. Non-EUR or missing amounts count as 0.
 */
export function monthlyRecurringCents(opts: {
  unitAmount: number | null | undefined;
  currency?: string | null;
  interval?: string | null;
  intervalCount?: number | null;
  quantity?: number | null;
}): number {
  if (opts.unitAmount == null || !opts.interval) return 0;
  if (opts.currency && opts.currency.toLowerCase() !== "eur") return 0;

  const qty = opts.quantity && opts.quantity > 0 ? opts.quantity : 1;
  const count =
    opts.intervalCount && opts.intervalCount > 0 ? opts.intervalCount : 1;
  const total = opts.unitAmount * qty;

  if (opts.interval === "month") return total / count;
  if (opts.interval === "year") return total / (12 * count);
  if (opts.interval === "week") return (total * 52) / (12 * count);
  if (opts.interval === "day") return (total * 365) / (12 * count);
  return 0;
}
