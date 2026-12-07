import ClientContactForm from "@/components/dashboard/ClientContactForm";
import ClientPrivacyActions from "@/components/dashboard/ClientPrivacyActions";
import ClientNotesPanel, {
  type ClientNoteItem,
} from "@/components/dashboard/ClientNotesPanel";
import { Card } from "@/components/ds/Card";
import pool from "@/lib/db";
import { bcp47ForLocale } from "@/lib/i18n/locale-format";
import { getServerTranslations } from "@/lib/i18n/server";
import { getTenant } from "@/lib/tenant";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  formatInZone,
  isValidIanaTimezone,
} from "@/lib/timezone";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tenant = await getTenant();
  if (!tenant) notFound();
  const { locale, t } = await getServerTranslations();
  const copy = t.dashboard.customers;
  const dateLocale = bcp47ForLocale(locale);
  const tenantZone =
    tenant.iana_timezone && isValidIanaTimezone(tenant.iana_timezone)
      ? tenant.iana_timezone
      : DEFAULT_FALLBACK_TIMEZONE;

  const clientResult = await pool.query(
    `SELECT id, name, email, phone
     FROM clients
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [id, tenant.id]
  );
  const client = clientResult.rows[0];
  if (!client) notFound();

  const [bookingsResult, notesResult, servicesResult] = await Promise.all([
    pool.query(
      `SELECT b.id, b.booking_start_utc, b.status,
              s.name AS service_name, st.name AS staff_name, s.id AS service_id
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN staff st ON st.id = b.staff_id
       WHERE b.client_id = $1 AND b.tenant_id = $2
       ORDER BY b.booking_start_utc DESC`,
      [id, tenant.id]
    ),
    pool.query(
      `SELECT n.id, n.body, n.created_at, n.author_staff_id, n.booking_id, n.service_id,
              st.name AS author_name, s.name AS service_name, b.booking_start_utc
       FROM client_notes n
       LEFT JOIN staff st ON st.id = n.author_staff_id AND st.tenant_id = n.tenant_id
       LEFT JOIN services s ON s.id = n.service_id AND s.tenant_id = n.tenant_id
       LEFT JOIN bookings b ON b.id = n.booking_id AND b.tenant_id = n.tenant_id
       WHERE n.tenant_id = $1 AND n.client_id = $2
       ORDER BY n.created_at DESC`,
      [tenant.id, id]
    ),
    pool.query(
      `SELECT id, name FROM services WHERE tenant_id = $1 ORDER BY name`,
      [tenant.id]
    ),
  ]);

  const visitLabel = (instant: string | Date | null) =>
    instant
      ? formatInZone(
          new Date(instant),
          tenantZone,
          { dateStyle: "medium", timeStyle: "short" },
          dateLocale
        )
      : null;

  const notes: ClientNoteItem[] = notesResult.rows.map((note) => ({
    id: note.id as string,
    body: note.body as string,
    createdLabel: visitLabel(note.created_at) ?? "",
    authorName: (note.author_name as string | null) ?? copy.authorOwner,
    authorStaffId: (note.author_staff_id as string | null) ?? null,
    bookingId: (note.booking_id as string | null) ?? null,
    serviceId: (note.service_id as string | null) ?? null,
    serviceName: (note.service_name as string | null) ?? null,
    visitLabel: visitLabel(note.booking_start_utc),
  }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href="/customers" className="text-caption font-semibold text-ink-500 no-underline">
        ← {copy.backToClients}
      </Link>
      <h1 className="text-h2 font-bold text-ink-900">{client.name}</h1>

      <Card variant="outlined">
        <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.contactTitle}</h2>
        <ClientContactForm
          clientId={client.id}
          name={client.name}
          email={client.email}
          phone={client.phone}
        />
      </Card>

      <Card variant="outlined">
        <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.visitHistory}</h2>
        {bookingsResult.rows.length === 0 ? (
          <p className="text-body-sm text-ink-500">{copy.noVisits}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bookingsResult.rows.map((booking) => (
              <li key={booking.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink-100 py-2 text-body-sm">
                <span>
                  {visitLabel(booking.booking_start_utc)} · {booking.service_name} · {booking.staff_name}
                </span>
                <span className="text-caption uppercase text-ink-500">{booking.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card variant="outlined">
        <ClientPrivacyActions clientId={client.id} />
      </Card>

      <Card variant="outlined">
        <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.notesTitle}</h2>
        <ClientNotesPanel
          clientId={client.id}
          notes={notes}
          bookings={bookingsResult.rows.map((booking) => ({
            id: booking.id as string,
            label: `${visitLabel(booking.booking_start_utc)} · ${booking.service_name}`,
          }))}
          services={servicesResult.rows.map((service) => ({
            id: service.id as string,
            label: service.name as string,
          }))}
          canModerate
          currentStaffId={null}
        />
      </Card>
    </div>
  );
}
