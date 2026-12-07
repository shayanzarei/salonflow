import { Card } from "@/components/ds/Card";
import pool from "@/lib/db";
import { formatEUR } from "@/lib/format-currency";
import { getServerTranslations } from "@/lib/i18n/server";
import { getStripeClient } from "@/lib/stripe";
import { monthlyRecurringCents } from "@/lib/stripe-mrr";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  formatInZone,
} from "@/lib/timezone";
import Link from "next/link";

const TRIAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

async function paidPlanMrrEuros(): Promise<number> {
  const result = await pool.query(
    `SELECT stripe_subscription_id
       FROM tenants
      WHERE is_admin = false
        AND tenant_status = 'active'
        AND stripe_subscription_id IS NOT NULL
        AND btrim(stripe_subscription_id) <> ''`
  );
  if (result.rows.length === 0) return 0;

  let cents = 0;
  try {
    const stripe = getStripeClient();
    for (const row of result.rows) {
      const id = String(row.stripe_subscription_id);
      try {
        const sub = await stripe.subscriptions.retrieve(id);
        if (sub.status !== "active") continue;
        for (const item of sub.items.data) {
          cents += monthlyRecurringCents({
            unitAmount: item.price.unit_amount,
            currency: item.price.currency,
            interval: item.price.recurring?.interval,
            intervalCount: item.price.recurring?.interval_count,
            quantity: item.quantity,
          });
        }
      } catch {
        // Subscription is not in this Stripe account. Skip it.
      }
    }
  } catch {
    return 0;
  }

  return cents / 100;
}

export default async function AdminOverviewPage() {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + TRIAL_WINDOW_MS);
  const { locale, t } = await getServerTranslations();
  const copy = t.admin;

  const [tenantsResult, bookingsResult, revenueResult, pendingResult, trialsResult, mrr] =
    await Promise.all([
      pool.query(`SELECT COUNT(*) FROM tenants WHERE is_admin = false`),
      pool.query(`SELECT COUNT(*) FROM bookings`),
      pool.query(
        `SELECT COALESCE(SUM(s.price), 0) as total
           FROM bookings b
           JOIN services s ON b.service_id = s.id
          WHERE b.status = 'confirmed'`
      ),
      pool.query(
        `SELECT COUNT(*) FROM tenants
          WHERE is_admin = false
            AND website_status = 'pending_approval'`
      ),
      pool.query(
        `SELECT COUNT(*) FROM tenants
          WHERE is_admin = false
            AND tenant_status = 'trial'
            AND trial_ends_at > $1
            AND trial_ends_at <= $2`,
        [now.toISOString(), windowEnd.toISOString()]
      ),
      paidPlanMrrEuros(),
    ]);

  const through = formatInZone(
    windowEnd,
    DEFAULT_FALLBACK_TIMEZONE,
    { day: "numeric", month: "short", year: "numeric" },
    locale === "nl" ? "nl-NL" : "en-GB"
  );

  const stats: {
    label: string;
    value: string;
    hint?: string;
    href?: string;
  }[] = [
    { label: copy.totalSalons, value: String(tenantsResult.rows[0].count) },
    { label: copy.totalBookings, value: String(bookingsResult.rows[0].count) },
    {
      label: copy.salonBookingRevenue,
      value: formatEUR(parseFloat(revenueResult.rows[0].total)),
    },
    {
      label: copy.pendingApprovals,
      value: String(pendingResult.rows[0].count),
      href: "/admin/tenants?status=pending_approval",
    },
    {
      label: copy.trialsEnding,
      value: String(trialsResult.rows[0].count),
      hint: `${copy.trialsThrough} ${through}`,
    },
    { label: copy.mrrPaid, value: formatEUR(mrr) },
  ];

  return (
    <div className="min-w-0">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-h2 font-bold text-ink-900">{copy.overviewTitle}</h1>
        <p className="mt-1 text-body-sm text-ink-500 sm:text-body">
          {copy.overviewSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {stats.map((stat) => {
          const card = (
            <Card variant="outlined" className={stat.href ? "h-full" : undefined}>
              <p className="text-body-sm text-ink-500">{stat.label}</p>
              <p className="mt-1 text-h2 font-semibold text-ink-900">{stat.value}</p>
              {stat.hint ? (
                <p className="mt-1 text-caption text-ink-500">{stat.hint}</p>
              ) : null}
            </Card>
          );
          if (!stat.href) {
            return <div key={stat.label}>{card}</div>;
          }
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              {card}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
