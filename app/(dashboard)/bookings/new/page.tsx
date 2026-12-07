import pool from '@/lib/db';
import { getTenant } from '@/lib/tenant';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import AddBookingForm from '@/components/dashboard/AddBookingForm';

export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const tenant = await getTenant();
  if (!tenant) notFound();
  const { client: clientId } = await searchParams;

  const [servicesResult, staffResult, clientResult] = await Promise.all([
    pool.query(`SELECT * FROM services WHERE tenant_id = $1 ORDER BY name`, [tenant.id]),
    pool.query(`SELECT * FROM staff WHERE tenant_id = $1 ORDER BY name`, [tenant.id]),
    clientId
      ? pool.query(
          `SELECT id, name, email, phone
           FROM clients
           WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
          [clientId, tenant.id]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  return (
    <div className="min-w-0">
      <div className="mb-6 sm:mb-7">
        <Link
          href="/bookings"
          className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-body-sm text-ink-500 no-underline"
        >
          ← Back to Bookings
        </Link>
        <h1 className="text-h2 font-bold text-ink-900 sm:text-h1">
          Add Booking
        </h1>
        <p className="mt-1 text-body-sm text-ink-500 sm:text-body">
          Manually create a booking for a client
        </p>
      </div>

      <AddBookingForm
        services={servicesResult.rows}
        staffList={staffResult.rows}
        brand={tenant.primary_color ?? 'var(--color-brand-600)'}
        initialClient={clientResult.rows[0] ?? null}
      />
    </div>
  );
}