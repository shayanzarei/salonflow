"use client";

import { Button } from "@/components/ds/Button";
import { CheckoutResultLayout } from "@/components/marketing/CheckoutResultLayout";
import { CheckCircleIcon } from "@/components/ui/Icons";
import Link from "next/link";
import { useEffect, useState } from "react";

/** Generic status only — never tenant rows or credentials from the API. */
type SessionPayload = {
  status: string | null;
  payment_status: string | null;
  provisioned: boolean;
  outcome?: string | null;
  provisioning_error?: string | null;
  error?: string;
};

export function CheckoutSuccessContent({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<SessionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/stripe/checkout/session?session_id=${encodeURIComponent(sessionId)}`
        );
        const json = (await res.json()) as SessionPayload;
        if (!res.ok) {
          throw new Error(json.error ?? "Could not confirm your payment.");
        }
        if (!cancelled) setData(json);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Something went wrong.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const pendingAsync =
    !loading &&
    !error &&
    data &&
    (data.status !== "complete" ||
      (data.payment_status !== "paid" &&
        data.payment_status !== "no_payment_required"));

  const pendingClaim = data?.outcome === "pending_claim";

  return (
    <CheckoutResultLayout>
      <div className="mx-auto flex w-full max-w-lg flex-col items-center text-center">
        <div
          className={`mb-6 flex h-16 w-16 items-center justify-center rounded-2xl ${
            pendingAsync || pendingClaim
              ? "bg-amber-100 text-amber-800"
              : "bg-emerald-100 text-emerald-700"
          }`}
        >
          <CheckCircleIcon size={36} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {loading
            ? "Setting up your account…"
            : pendingAsync
              ? "Almost there"
              : pendingClaim
                ? "Payment received"
                : "You're all set!"}
        </h1>
        <p className="mt-3 text-sm text-slate-600 sm:text-base">
          {loading
            ? "Confirming your payment…"
            : error
              ? error
              : pendingAsync
                ? "Your bank is still confirming this payment. Your account will be activated automatically once it clears."
                : pendingClaim
                  ? "This email is already linked to an existing SoloHub account. We did not create a second salon. Check your inbox for instructions to log in and link this payment, or contact support."
                  : data?.provisioned
                    ? "Your subscription is active. Sign in below to access your account."
                    : "Payment confirmed. If your account isn't updated yet, please contact support."}
        </p>

        <div className="mt-10 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href="/login">
            <Button className="w-full sm:w-auto">Sign in</Button>
          </Link>
          <Link href="/">
            <Button variant="secondary" className="w-full sm:w-auto">
              Back to home
            </Button>
          </Link>
        </div>
      </div>
    </CheckoutResultLayout>
  );
}
