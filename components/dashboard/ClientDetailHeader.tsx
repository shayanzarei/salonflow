"use client";

import { Avatar } from "@/components/ds/Avatar";
import { Badge } from "@/components/ds/Badge";
import { Button } from "@/components/ds/Button";
import { useLocale } from "@/lib/i18n/context";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type BadgeVariant = "neutral" | "info" | "success" | "warning" | "danger" | "brand";

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  VIP: "warning",
  Regular: "neutral",
  New: "success",
  "At Risk": "danger",
};

export default function ClientDetailHeader({
  clientId,
  name,
  sinceLabel,
  status,
  statusLabel,
  brand,
  editing,
  backHref,
  showActions,
}: {
  clientId: string;
  name: string;
  sinceLabel: string;
  status: string;
  statusLabel: string;
  brand: string;
  editing: boolean;
  backHref: string;
  showActions: boolean;
}) {
  const { t } = useLocale();
  const copy = t.dashboard.customers;
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);

  function toggleEdit() {
    const params = new URLSearchParams(window.location.search);
    if (editing) params.delete("edit");
    else params.set("edit", "1");
    const query = params.toString();
    router.replace(
      `/customers/${clientId}${query ? `?${query}` : ""}`,
      { scroll: false }
    );
  }

  async function removeClient() {
    setPending(true);
    const res = await fetch(`/api/clients/${clientId}/delete`, { method: "POST" });
    setPending(false);
    if (res.ok) router.push("/customers");
  }

  return (
    <div className="min-w-0">
      <Link href={backHref} className="text-caption font-semibold text-ink-500 no-underline">
        ← {copy.backToClients}
      </Link>
      <div className="mt-3 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            name={name}
            size="lg"
            className="text-body text-white"
            style={{ background: brand }}
          />
          <div className="min-w-0">
            <h1 className="truncate text-h2 font-bold text-ink-900">{name}</h1>
            <p className="text-caption text-ink-500">{sinceLabel}</p>
            <div className="mt-1">
              <Badge variant={STATUS_VARIANT[status] ?? "neutral"}>{statusLabel}</Badge>
            </div>
          </div>
        </div>
        {showActions ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="primary" size="sm" style={{ backgroundColor: brand }}>
              <Link href={`/bookings/new?client=${clientId}`}>{copy.newBooking}</Link>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={toggleEdit}>
              {copy.editClient}
            </Button>
            <div className="relative">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-expanded={menuOpen}
                aria-label={copy.moreActions}
                onClick={() => setMenuOpen((open) => !open)}
              >
                ⋯
              </Button>
              {menuOpen ? (
                <div className="absolute right-0 z-20 mt-1 w-48 rounded-sm border border-ink-200 bg-ink-0 p-1 shadow-sm">
                  <a
                    href={`/api/clients/${clientId}/export`}
                    className="block rounded-sm px-3 py-2 text-body-sm text-ink-800 no-underline hover:bg-ink-50"
                  >
                    {copy.exportData}
                  </a>
                  <button
                    type="button"
                    className="block w-full rounded-sm px-3 py-2 text-left text-body-sm text-danger-600 hover:bg-ink-50"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(true);
                    }}
                  >
                    {copy.deleteClient}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {confirmDelete ? (
        <div className="mt-4 rounded-sm border border-danger-200 bg-danger-50 p-3">
          <p className="text-body-sm text-ink-800">{copy.deleteClientConfirm}</p>
          <p className="mt-1 text-caption text-ink-500">{copy.deleteClientHelp}</p>
          <div className="mt-3 flex gap-3">
            <Button type="button" variant="primary" size="sm" disabled={pending} onClick={() => void removeClient()}>
              {copy.deleteClient}
            </Button>
            <button type="button" className="text-caption text-ink-600" onClick={() => setConfirmDelete(false)}>
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
