"use client";

import { useEffect, useState } from "react";
import {
  Table,
  TableContainer,
  TBodyRow,
  TD,
  TH,
  THeadRow,
} from "@/components/ds/Table";
import { resolveAccessState, type AccessState } from "@/lib/tenant-access";

type Plan = "solo" | "hub" | "agency";
type BillingCycle = "monthly" | "annual";

type TenantBilling = {
  plan_tier: Plan;
  tenant_status: "trial" | "active" | "suspended";
  website_status: "draft" | "pending_approval" | "published" | null;
  trial_ends_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  primary_color: string | null;
};

type Payment = {
  id: string;
  created_at: string;
  event_type: string;
  plan: string | null;
  billing_cycle: string | null;
  amount_cents: number | null;
  currency: string | null;
  payment_status: string | null;
  invoice_id: string | null;
  livemode: boolean;
};

const PLAN_META: Record<
  Plan,
  {
    name: string;
    monthlyPrice: number;
    annualPrice: number;
    features: string[];
  }
> = {
  solo: {
    name: "Solo",
    monthlyPrice: 17,
    annualPrice: 156,
    features: [
      "1 Staff Profile",
      "100 Bookings/mo",
      "Professional Booking Page",
      "Website Builder (1 template)",
      "Booking Confirmations",
      "Email Support",
    ],
  },
  hub: {
    name: "Hub",
    monthlyPrice: 37,
    annualPrice: 348,
    features: [
      "Up to 5 Staff Members",
      "Unlimited Bookings",
      "Professional Booking Page",
      "Website Builder (6 templates)",
      "Automated Email Reminders",
      "Full Staff Portals",
      "Booking Confirmations",
      "Email Support",
    ],
  },
  agency: {
    name: "Agency",
    monthlyPrice: 67,
    annualPrice: 636,
    features: [
      "Up to 15 Staff Members",
      "Unlimited Bookings",
      "Review request emails",
      "Website Builder (6 templates)",
      "Automated Email Reminders",
      "Full Staff Portals",
      "Customer notes & history",
      "Priority Email Support",
    ],
  },
};

const UPGRADE_ORDER: Plan[] = ["solo", "hub", "agency"];

function formatCents(cents: number | null, currency: string | null) {
  if (cents === null) return "—";
  const amount = cents / 100;
  const cur = (currency ?? "eur").toUpperCase();
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: cur,
  }).format(amount);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function eventLabel(event_type: string) {
  if (event_type === "checkout.session.completed")
    return "Subscription started";
  if (event_type === "invoice.paid") return "Invoice paid";
  if (event_type === "invoice.payment_failed") return "Payment failed";
  return event_type;
}

function statusBadge(event_type: string) {
  if (event_type === "invoice.payment_failed") {
    return (
      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700 border border-green-200">
      Paid
    </span>
  );
}

export default function BillingPage() {
  const [tenant, setTenant] = useState<TenantBilling | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [managingPortal, setManagingPortal] = useState(false);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("monthly");
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);

  // Client mirror of isBetaModeEnabled(): beta on unless explicitly "false".
  const isBetaMode = process.env.NEXT_PUBLIC_BETA_MODE !== "false";

  useEffect(() => {
    async function load() {
      const [tenantRes, paymentsRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/billing/payments"),
      ]);
      const tenantData = await tenantRes.json();
      const paymentsData = await paymentsRes.json();
      setTenant(tenantData);
      setPayments(paymentsData.payments ?? []);
      setLoading(false);
    }
    load();
  }, []);

  async function handleUpgrade(access: AccessState) {
    if (!selectedPlan || isBetaMode) return;
    setUpgrading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlan,
          billingCycle: selectedCycle,
          email: undefined,
          trialEndsAt:
            access.kind === "trial" ? tenant?.trial_ends_at : undefined,
        }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } finally {
      setUpgrading(false);
    }
  }

  async function handleManagePortal() {
    setManagingPortal(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } finally {
      setManagingPortal(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 pb-12 animate-pulse">
        <div className="h-8 w-48 rounded bg-gray-100" />
        <div className="h-40 rounded-2xl bg-gray-100" />
        <div className="h-64 rounded-2xl bg-gray-100" />
      </div>
    );
  }

  if (!tenant) return null;

  const brand = tenant.primary_color ?? "var(--color-brand-600)";
  const plan = tenant.plan_tier;
  const meta = PLAN_META[plan];
  const access = resolveAccessState(
    {
      tenant_status: tenant.tenant_status,
      trial_ends_at: tenant.trial_ends_at,
      stripe_subscription_id: tenant.stripe_subscription_id,
      website_status: tenant.website_status,
    },
    new Date(),
    { betaMode: isBetaMode }
  );
  const isPaid = access.kind === "paid";
  const trialDays = access.kind === "trial" ? access.daysLeft : 0;
  const trialUrgent = access.kind === "trial" && access.daysLeft <= 3;

  const availableUpgrades = UPGRADE_ORDER.filter(
    (p) => UPGRADE_ORDER.indexOf(p) > UPGRADE_ORDER.indexOf(plan)
  );
  const availableDowngrades = UPGRADE_ORDER.filter(
    (p) => UPGRADE_ORDER.indexOf(p) < UPGRADE_ORDER.indexOf(plan)
  );

  const statusBadgeLabel =
    access.kind === "beta"
      ? "Beta"
      : access.kind === "trial"
        ? "Trial"
        : access.kind === "paid"
          ? "Active"
          : access.kind === "suspended"
            ? "Suspended"
            : "Expired";

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Plan & billing</h1>
        <p className="mt-1 text-gray-500">
          Manage your subscription and view payment history.
        </p>
      </div>

      {/* Single status block (BW-03) */}
      {access.kind === "beta" ? (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-5 py-4">
          <p className="font-semibold text-violet-900">
            You&apos;re on the SoloHub private beta — free while beta is open
          </p>
          <p className="mt-0.5 text-sm text-violet-800">
            Paid plans open after the beta. We&apos;ll email you before billing
            starts. No action needed.
          </p>
        </div>
      ) : null}
      {access.kind === "trial" ? (
        <div
          className="rounded-xl border px-5 py-4"
          style={{
            borderColor: trialUrgent ? "#FED7AA" : "#A7F3D0",
            backgroundColor: trialUrgent ? "#FFF7ED" : "#ECFDF5",
          }}
        >
          <p
            className="font-semibold"
            style={{ color: trialUrgent ? "#9A3412" : "#065F46" }}
          >
            {trialDays === 1
              ? "Last day of your free trial"
              : `${trialDays} days left in your free trial`}
          </p>
          <p
            className="mt-0.5 text-sm"
            style={{ color: trialUrgent ? "#C2410C" : "#047857" }}
          >
            You have full access until your trial ends.
          </p>
        </div>
      ) : null}
      {access.kind === "paid" ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <p className="font-semibold text-emerald-900">
            Paid subscription active
          </p>
          <p className="mt-0.5 text-sm text-emerald-800">
            Manage renewals and payment method below.
          </p>
        </div>
      ) : null}
      {access.kind === "expired" ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4">
          <p className="font-semibold text-red-800">Your free trial has ended</p>
          <p className="mt-0.5 text-sm text-red-700">
            Choose a plan below to keep access to your account.
          </p>
        </div>
      ) : null}
      {access.kind === "suspended" ? (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-5 py-4">
          <p className="font-semibold text-orange-800">
            Your account is suspended
          </p>
          <p className="mt-0.5 text-sm text-orange-700">
            Please update your payment method to restore access.
          </p>
        </div>
      ) : null}

      {/* Current plan card */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span
              className="inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide text-white"
              style={{ backgroundColor: brand }}
            >
              {meta.name} plan · {statusBadgeLabel}
            </span>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              €{meta.monthlyPrice}
              <span className="text-sm font-normal text-gray-500">/mo</span>
            </p>
          </div>

          {isPaid ? (
            <button
              onClick={handleManagePortal}
              disabled={managingPortal || isBetaMode}
              title={
                isBetaMode ? "Paid plans open after the beta" : undefined
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {managingPortal ? "Opening…" : "Manage subscription ↗"}
            </button>
          ) : null}
        </div>

        <ul className="mt-4 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {meta.features.map((f) => (
            <li
              key={f}
              className="flex items-center gap-2 text-sm text-gray-700"
            >
              <span className="text-green-500 font-bold">✓</span>
              {f}
            </li>
          ))}
        </ul>
      </div>

      {/* Upgrade / change plan section */}
      {(!isPaid ||
        availableUpgrades.length > 0 ||
        availableDowngrades.length > 0) && (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              {isPaid ? "Change your plan" : "Choose a plan"}
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {isBetaMode
                ? "Paid plans open after the beta. You can preview plans below."
                : isPaid
                  ? "Upgrade or downgrade at any time — changes take effect on your next billing cycle."
                  : "Subscribe to keep full access after your trial ends."}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50">
            {(["monthly", "annual"] as BillingCycle[]).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setSelectedCycle(cycle)}
                className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-colors ${
                  selectedCycle === cycle
                    ? "bg-white shadow-sm text-gray-900"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {cycle === "monthly" ? "Monthly" : "Annual"}
                {cycle === "annual" && (
                  <span className="ml-1.5 text-xs font-bold text-green-600">
                    Save 20%
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {UPGRADE_ORDER.map((p) => {
              const m = PLAN_META[p];
              const price =
                selectedCycle === "monthly"
                  ? m.monthlyPrice
                  : Math.round(m.annualPrice / 12);
              const isCurrent = p === plan;
              const showAsCurrent = isCurrent && isPaid;
              const isSelected = selectedPlan === p;

              return (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    setSelectedPlan(p === selectedPlan ? null : p)
                  }
                  disabled={showAsCurrent || isBetaMode}
                  title={
                    isBetaMode ? "Paid plans open after the beta" : undefined
                  }
                  className={`relative rounded-xl border-2 p-4 text-left transition-all ${
                    isSelected
                      ? "border-brand-600 bg-[#F0FDFC]"
                      : showAsCurrent || isBetaMode
                        ? "border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed"
                        : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  {showAsCurrent && (
                    <span className="absolute top-2 right-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-bold text-gray-600">
                      Current
                    </span>
                  )}
                  <p className="font-bold text-gray-900">{m.name}</p>
                  <p className="text-xl font-bold text-gray-900 mt-1">
                    €{price}
                    <span className="text-xs font-normal text-gray-500">
                      /mo
                    </span>
                  </p>
                  {selectedCycle === "annual" && (
                    <p className="text-xs text-gray-400">€{m.annualPrice}/yr</p>
                  )}
                </button>
              );
            })}
          </div>

          {isBetaMode ? (
            <p className="rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
              Paid plans open after the beta. Checkout stays disabled until
              then.
            </p>
          ) : null}

          {!isBetaMode &&
            selectedPlan &&
            (selectedPlan !== plan || !isPaid) && (
              <div className="space-y-3">
                {access.kind === "trial" && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                    <span className="font-semibold">
                      Your {trialDays} remaining trial day
                      {trialDays !== 1 ? "s" : ""} carry over.
                    </span>{" "}
                    We&apos;ll collect your card details now but won&apos;t
                    charge you until{" "}
                    <span className="font-semibold">
                      {new Date(tenant.trial_ends_at!).toLocaleDateString(
                        "nl-NL",
                        { day: "numeric", month: "long", year: "numeric" }
                      )}
                    </span>
                    .
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleUpgrade(access)}
                  disabled={upgrading}
                  className="w-full rounded-xl py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ backgroundColor: brand }}
                >
                  {upgrading
                    ? "Redirecting to checkout…"
                    : `Subscribe to ${PLAN_META[selectedPlan].name} — €${
                        selectedCycle === "monthly"
                          ? PLAN_META[selectedPlan].monthlyPrice
                          : Math.round(
                              PLAN_META[selectedPlan].annualPrice / 12
                            )
                      }/mo`}
                </button>
              </div>
            )}
        </div>
      )}

      {/* Payment history */}
      <TableContainer className="rounded-2xl border-gray-100 shadow-sm">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900">Payment history</h2>
        </div>

        {payments.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-gray-400">No payments yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <THeadRow>
                  <TH>Date</TH>
                  <TH>Description</TH>
                  <TH>Plan</TH>
                  <TH>Amount</TH>
                  <TH>Status</TH>
                </THeadRow>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {payments.map((p) => (
                  <TBodyRow key={p.id}>
                    <TD className="whitespace-nowrap text-gray-600">
                      {formatDate(p.created_at)}
                    </TD>
                    <TD className="font-medium text-gray-800">
                      {eventLabel(p.event_type)}
                    </TD>
                    <TD className="capitalize text-gray-600">
                      {p.plan
                        ? `${p.plan}${p.billing_cycle ? ` · ${p.billing_cycle}` : ""}`
                        : "—"}
                    </TD>
                    <TD className="font-semibold text-gray-900">
                      {formatCents(p.amount_cents, p.currency)}
                    </TD>
                    <TD>{statusBadge(p.event_type)}</TD>
                  </TBodyRow>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </TableContainer>
    </div>
  );
}
