"use client";

import { Button } from "@/components/ds/Button";
import { useLocale } from "@/lib/i18n/context";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ClientContactForm({
  clientId,
  name,
  email,
  phone,
}: {
  clientId: string;
  name: string;
  email: string | null;
  phone: string | null;
}) {
  const { t } = useLocale();
  const copy = t.dashboard.customers;
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
  const [nextEmail, setNextEmail] = useState(email ?? "");
  const [nextPhone, setNextPhone] = useState(phone ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    setError("");
    const res = await fetch(`/api/clients/${clientId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: nextName,
        email: nextEmail,
        phone: nextPhone,
      }),
    });
    setPending(false);
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      setError(payload.error ?? copy.saveContact);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-3">
      <label className="text-caption font-semibold text-ink-700">
        {copy.colClient}
        <input
          value={nextName}
          onChange={(e) => setNextName(e.target.value)}
          className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
        />
      </label>
      <label className="text-caption font-semibold text-ink-700">
        Email
        <input
          type="email"
          value={nextEmail}
          onChange={(e) => setNextEmail(e.target.value)}
          className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
        />
      </label>
      <label className="text-caption font-semibold text-ink-700">
        {copy.colContact}
        <input
          value={nextPhone}
          onChange={(e) => setNextPhone(e.target.value)}
          className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
        />
      </label>
      <Button type="button" variant="primary" size="sm" disabled={pending} onClick={() => void save()}>
        {copy.saveContact}
      </Button>
      {error ? <p className="text-caption text-danger-600">{error}</p> : null}
    </div>
  );
}
