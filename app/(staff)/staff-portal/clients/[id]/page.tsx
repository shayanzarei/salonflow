import CustomerDetailView from "@/components/dashboard/CustomerDetailView";
import { authOptions } from "@/lib/auth-options";
import { canReadClient } from "@/lib/client-notes";
import { fetchClientRecord } from "@/lib/client-record";
import pool from "@/lib/db";
import { bcp47ForLocale } from "@/lib/i18n/locale-format";
import { getServerTranslations } from "@/lib/i18n/server";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  isValidIanaTimezone,
} from "@/lib/timezone";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

export default async function StaffClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ h?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.tenantId || !session.isStaff || !session.staffId) {
    redirect("/login");
  }
  const { id } = await params;
  const query = await searchParams;
  const allowed = await canReadClient(
    pool,
    { tenantId: session.tenantId, staffId: session.staffId },
    id
  );
  if (!allowed) notFound();

  const tenantResult = await pool.query(
    `SELECT primary_color, iana_timezone FROM tenants WHERE id = $1`,
    [session.tenantId]
  );
  const tenant = tenantResult.rows[0];
  if (!tenant) notFound();
  const record = await fetchClientRecord(pool, session.tenantId, id);
  if (!record) notFound();

  const { locale, t } = await getServerTranslations();
  const tenantZone =
    tenant.iana_timezone && isValidIanaTimezone(tenant.iana_timezone)
      ? tenant.iana_timezone
      : DEFAULT_FALLBACK_TIMEZONE;

  return (
    <CustomerDetailView
      record={record}
      zone={tenantZone}
      locale={locale}
      dateLocale={bcp47ForLocale(locale)}
      copy={t.dashboard.customers}
      brand={tenant.primary_color ?? "#7C3AED"}
      editing={false}
      historyPage={Number.parseInt(query.h ?? "1", 10) || 1}
      mode="staff"
      staffId={session.staffId}
    />
  );
}
