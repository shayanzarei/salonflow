"use client";

import { Button } from "@/components/ds/Button";
import { Card } from "@/components/ds/Card";
import { useLocale } from "@/lib/i18n/context";
import { isValidPhone, PHONE_INPUT_PATTERN } from "@/lib/phone";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type ClientStats = {
  visits: number;
  noShows: number;
  cancellations: number;
  spentLabel: string;
  averageLabel: string;
  nextLabel: string | null;
};

export default function ClientProfileCard({
  clientId,
  name,
  email,
  phone,
  birthday,
  birthdayLabel,
  clientInfo,
  editing,
  stats,
}: {
  clientId: string;
  name: string;
  email: string | null;
  phone: string | null;
  birthday: string | null;
  birthdayLabel: string | null;
  clientInfo: string | null;
  editing: boolean;
  stats: ClientStats;
}) {
  const { t } = useLocale();
  const copy = t.dashboard.customers;
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
  const [nextEmail, setNextEmail] = useState(email ?? "");
  const [nextPhone, setNextPhone] = useState(phone ?? "");
  const [nextBirthday, setNextBirthday] = useState(birthday ?? "");
  const [nextInfo, setNextInfo] = useState(clientInfo ?? "");
  const [error, setError] = useState("");
  const [taken, setTaken] = useState<{ id: string; name: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function save() {
    setError("");
    setTaken(null);
    const emailValue = nextEmail.trim();
    if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
      setError(copy.emailInvalid);
      return;
    }
    if (!isValidPhone(nextPhone)) {
      setError(copy.phoneInvalid);
      return;
    }
    setPending(true);
    const res = await fetch(`/api/clients/${clientId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: nextName,
        email: emailValue,
        phone: nextPhone,
        birthday: nextBirthday,
        clientInfo: nextInfo,
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      otherClient?: { id: string; name: string };
    };
    setPending(false);
    if (!res.ok) {
      if (payload.error === "email_taken" && payload.otherClient) {
        setTaken(payload.otherClient);
        return;
      }
      if (payload.error === "email_invalid") setError(copy.emailInvalid);
      else if (payload.error === "phone_invalid") setError(copy.phoneInvalid);
      else setError(copy.saveContact);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    params.delete("edit");
    const query = params.toString();
    router.replace(
      `/customers/${clientId}${query ? `?${query}` : ""}`,
      { scroll: false }
    );
    router.refresh();
  }

  const fields = [
    { label: copy.statVisits, value: String(stats.visits) },
    { label: copy.statNoShows, value: String(stats.noShows) },
    { label: copy.statCancellations, value: String(stats.cancellations) },
    { label: copy.statSpent, value: stats.spentLabel },
    { label: copy.statAverage, value: stats.averageLabel },
    { label: copy.statNext, value: stats.nextLabel ?? copy.noNext },
  ];

  return (
    <Card variant="outlined" className="min-w-0">
      <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.contactTitle}</h2>
      {editing ? (
        <div className="grid gap-3">
          <label className="text-caption font-semibold text-ink-700">
            {copy.colClient}
            <input
              value={nextName}
              onChange={(e) => setNextName(e.target.value)}
              required
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
            />
          </label>
          <label className="text-caption font-semibold text-ink-700">
            {copy.emailLabel}
            <input
              type="email"
              value={nextEmail}
              onChange={(e) => setNextEmail(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
            />
          </label>
          <label className="text-caption font-semibold text-ink-700">
            {copy.phoneLabel}
            <input
              value={nextPhone}
              onChange={(e) => setNextPhone(e.target.value)}
              pattern={PHONE_INPUT_PATTERN}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
            />
          </label>
          <label className="text-caption font-semibold text-ink-700">
            {copy.birthdayLabel}
            <span className="ml-1 font-normal text-ink-400">({copy.optional})</span>
            <input
              type="date"
              value={nextBirthday}
              onChange={(e) => setNextBirthday(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
            />
          </label>
          <label className="text-caption font-semibold text-ink-700">
            {copy.clientInfoLabel}
            <span className="ml-1 font-normal text-ink-400">({copy.optional})</span>
            <input
              value={nextInfo}
              maxLength={280}
              placeholder={copy.clientInfoPlaceholder}
              onChange={(e) => setNextInfo(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 px-3 text-body-sm font-normal"
            />
          </label>
          <Button type="button" variant="primary" size="sm" disabled={pending || nextName.trim().length === 0} onClick={() => void save()}>
            {copy.saveContact}
          </Button>
          {taken ? (
            <p className="text-caption text-danger-600">
              {copy.emailTakenTemplate.split("{name}")[0]}
              <Link href={`/customers/${taken.id}`} className="font-semibold underline">
                {taken.name}
              </Link>
              {copy.emailTakenTemplate.split("{name}")[1] ?? ""}
            </p>
          ) : null}
          {error ? <p className="text-caption text-danger-600">{error}</p> : null}
        </div>
      ) : (
        <dl className="grid gap-2 text-body-sm">
          <div>
            <dt className="text-caption text-ink-500">{copy.colClient}</dt>
            <dd className="break-words text-ink-900">{name}</dd>
          </div>
          <div>
            <dt className="text-caption text-ink-500">{copy.emailLabel}</dt>
            <dd className="break-all">
              {email ? (
                <a href={`mailto:${email}`} className="text-brand-700">
                  {email}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-ink-500">{copy.phoneLabel}</dt>
            <dd>
              {phone ? (
                <a href={`tel:${phone}`} className="text-brand-700">
                  {phone}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-ink-500">{copy.birthdayLabel}</dt>
            <dd className="text-ink-900">{birthdayLabel ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-caption text-ink-500">{copy.clientInfoLabel}</dt>
            <dd className="whitespace-pre-wrap break-words text-ink-900">{clientInfo ?? "—"}</dd>
          </div>
        </dl>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink-100 pt-4">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-caption text-ink-500">{field.label}</dt>
            <dd className="break-words text-body-sm font-semibold text-ink-900">{field.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
