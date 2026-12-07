import CustomerDetailView from "@/components/dashboard/CustomerDetailView";
import { fetchClientRecord } from "@/lib/client-record";
import pool from "@/lib/db";
import { bcp47ForLocale } from "@/lib/i18n/locale-format";
import { getServerTranslations } from "@/lib/i18n/server";
import { getTenant } from "@/lib/tenant";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  isValidIanaTimezone,
} from "@/lib/timezone";
import { notFound } from "next/navigation";

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; h?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const tenant = await getTenant();
  if (!tenant) notFound();
  const { locale, t } = await getServerTranslations();
  const tenantZone =
    tenant.iana_timezone && isValidIanaTimezone(tenant.iana_timezone)
      ? tenant.iana_timezone
      : DEFAULT_FALLBACK_TIMEZONE;

  const record = await fetchClientRecord(pool, tenant.id, id);
  if (!record) notFound();

  return (
    <CustomerDetailView
      record={record}
      zone={tenantZone}
      locale={locale}
      dateLocale={bcp47ForLocale(locale)}
      copy={t.dashboard.customers}
      brand={tenant.primary_color ?? "var(--color-brand-600)"}
      editing={query.edit === "1"}
      historyPage={Number.parseInt(query.h ?? "1", 10) || 1}
      mode="owner"
    />
  );
}
