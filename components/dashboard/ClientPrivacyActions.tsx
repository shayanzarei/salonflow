"use client";

import { Button } from "@/components/ds/Button";
import { useLocale } from "@/lib/i18n/context";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ClientPrivacyActions({ clientId }: { clientId: string }) {
  const { t } = useLocale();
  const copy = t.dashboard.customers;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    const res = await fetch(`/api/clients/${clientId}/delete`, { method: "POST" });
    setPending(false);
    if (res.ok) router.push("/customers");
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-500">{copy.deleteClientHelp}</p>
      <div className="flex flex-wrap gap-3">
        <a
          href={`/api/clients/${clientId}/export`}
          className="inline-flex min-h-9 items-center rounded-sm border border-ink-200 px-3 text-caption font-semibold text-ink-800 no-underline"
        >
          {copy.exportData}
        </a>
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
          {copy.deleteClient}
        </Button>
      </div>
      {open ? (
        <div className="rounded-sm border border-danger-200 bg-danger-50 p-3">
          <p className="text-body-sm text-ink-800">{copy.deleteClientConfirm}</p>
          <div className="mt-3 flex gap-3">
            <Button type="button" variant="primary" size="sm" disabled={pending} onClick={() => void remove()}>
              {copy.deleteClient}
            </Button>
            <button type="button" className="text-caption text-ink-600" onClick={() => setOpen(false)}>
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}