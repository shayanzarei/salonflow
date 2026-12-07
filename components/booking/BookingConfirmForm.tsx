"use client";

import { Button } from "@/components/ds/Button";
import { Input } from "@/components/ds/Input";
import { useState, type FormEvent } from "react";

/**
 * Client island for the customer-details form on /book/confirm.
 *
 * Why this exists at all: previously the page used a native
 * `<form action="/api/bookings" method="POST">`. On the happy path the API
 * 302s to /book/success and the browser follows the redirect — fine. On any
 * 4xx/5xx the API returns `{"error": "..."}` JSON, the browser navigates to
 * that response, and the customer sees raw JSON in the address bar with no
 * way to retry. The most common failure (lost-the-race conflict, returned as
 * 409) is exactly the case where surfacing a clear error is most important —
 * the customer's existing time-slot selection is now invalid and they need to
 * be told before they re-pick.
 *
 * What this client component does:
 *  1. Submits via fetch with `redirect: "manual"`. The browser does NOT auto-
 *     follow the 302; we detect it by `response.type === "opaqueredirect"`
 *     (or a 0 status, depending on browser) and navigate via window.location.
 *  2. On any non-redirect response, parse the error body and render an inline
 *     red banner at the top of the form. Re-enables the submit button so the
 *     customer can edit + retry without losing their inputs.
 *  3. While the request is in flight: disable the button, swap its label, and
 *     prevent double-submit at the form level (`isSubmitting` short-circuits
 *     the handler).
 *
 * The fields and styling mirror the previous server-rendered form 1:1. We
 * keep the hidden inputs the API expects (`service_id`, `staff_id`, etc.; the
 * tenant is resolved server-side from the Host header)
 * rather than building a JSON payload, because the API already accepts
 * `formData` and there's no reason to fork the contract.
 */

type Props = {
  serviceId: string;
  staffId: string;
  bookedAt: string; // UTC ISO with explicit zone — passed through from the URL
  brand: string;
  labels: {
    fullName: string;
    placeholderName: string;
    emailAddress: string;
    placeholderEmail: string;
    phoneNumber: string;
    phoneOptional: string;
    placeholderPhone: string;
    confirmPolicyNotice: string;
    confirmBookingCta: string;
    submittingCta: string;
    genericError: string;
    phoneTitle: string;
  };
};

export default function BookingConfirmForm({
  serviceId,
  staffId,
  bookedAt,
  brand,
  labels,
}: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        body: formData,
        headers: { Accept: "application/json" },
      });

      let body: { id?: string; error?: string } | null = null;
      try {
        body = (await res.json()) as { id?: string; error?: string };
      } catch {
        body = null;
      }

      if (res.ok && body && typeof body.id === "string") {
        window.location.assign(
          `/book/success?booking=${encodeURIComponent(body.id)}`
        );
        return;
      }

      // UX-03: race/conflict / slot no longer offered — send back for fresh slots.
      if (res.status === 409) {
        const params = new URLSearchParams();
        params.set("conflict", "1");
        if (serviceId) params.set("service", serviceId);
        if (staffId) params.set("staff", staffId);
        window.location.assign(`/book/time?${params.toString()}`);
        return;
      }

      const message =
        (body && typeof body.error === "string" && body.error) ||
        labels.genericError;
      setErrorMessage(message);
      setIsSubmitting(false);
    } catch {
      // Network failure, request aborted, etc.
      setErrorMessage(labels.genericError);
      setIsSubmitting(false);
    }
  }

  return (
    <form
      action="/api/bookings"
      method="POST"
      onSubmit={handleSubmit}
      noValidate={false}
      className="flex flex-col gap-5"
    >
      <input type="hidden" name="service_id" value={serviceId} />
      <input type="hidden" name="staff_id" value={staffId} />
      <input type="hidden" name="booked_at" value={bookedAt} />

      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
        >
          <p className="m-0">{errorMessage}</p>
          <p className="mt-2 mb-0">
            <a
              href={`/book/time?service=${encodeURIComponent(serviceId)}&staff=${encodeURIComponent(staffId)}`}
              className="font-semibold underline underline-offset-2"
            >
              Choose another time
            </a>
          </p>
        </div>
      ) : null}

      <Input
        id="confirm-client-name"
        name="client_name"
        type="text"
        required
        label={labels.fullName}
        placeholder={labels.placeholderName}
        disabled={isSubmitting}
      />

      <Input
        id="confirm-client-email"
        name="client_email"
        type="email"
        required
        label={labels.emailAddress}
        placeholder={labels.placeholderEmail}
        disabled={isSubmitting}
      />

      <Input
        id="confirm-client-phone"
        name="client_phone"
        type="tel"
        // No HTML `pattern`: Chromium parses it with the Unicode-sets (`v`)
        // flag where most phone-friendly character classes throw a console
        // SyntaxError. Server-side isValidPhone still enforces the shape.
        title={labels.phoneTitle}
        label={labels.phoneNumber}
        optionalLabel={labels.phoneOptional}
        placeholder={labels.placeholderPhone}
        disabled={isSubmitting}
      />

      {/* Cancellation policy */}
      <div className="rounded-xl bg-ink-50 px-4 py-3.5">
        <p className="m-0 text-xs leading-relaxed text-ink-500">
          {labels.confirmPolicyNotice}
        </p>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="mt-1 w-full rounded-full"
        style={{ backgroundColor: brand }}
        disabled={isSubmitting}
        aria-busy={isSubmitting}
      >
        {isSubmitting ? labels.submittingCta : labels.confirmBookingCta}
      </Button>
    </form>
  );
}
