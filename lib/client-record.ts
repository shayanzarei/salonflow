import { NEXT_APPOINTMENT_SQL, VISIT_SQL } from "@/lib/client-stats";
import type { Pool } from "pg";

export type ClientRecord = {
  client: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    birthday: string | null;
    client_info: string | null;
    created_at: string;
  };
  stats: {
    visits: number;
    no_shows: number;
    cancellations: number;
    total_spent: number;
    last_visit: string | null;
    next_appointment: string | null;
    first_booking: string | null;
  };
  bookings: Array<{
    id: string;
    booking_start_utc: string;
    booking_end_utc: string;
    status: string;
    service_id: string;
    service_name: string;
    staff_name: string;
    price: number;
    note_count: number;
  }>;
  notes: Array<{
    id: string;
    body: string;
    created_at: string;
    updated_at: string;
    pinned: boolean;
    author_staff_id: string | null;
    author_name: string | null;
    booking_id: string | null;
    service_id: string | null;
    service_name: string | null;
    booking_start_utc: string | null;
  }>;
  services: Array<{ id: string; name: string }>;
};

export async function fetchClientRecord(
  db: Pool,
  tenantId: string,
  clientId: string
): Promise<ClientRecord | null> {
  const clientResult = await db.query(
    `SELECT id, name, email, phone, birthday::text AS birthday, client_info, created_at
     FROM clients
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [clientId, tenantId]
  );
  const client = clientResult.rows[0];
  if (!client) return null;

  const [statsResult, bookingsResult, notesResult, servicesResult] = await Promise.all([
    db.query(
      `SELECT
         COUNT(*) FILTER (WHERE ${VISIT_SQL})::int AS visits,
         COUNT(*) FILTER (WHERE b.status = 'no_show')::int AS no_shows,
         COUNT(*) FILTER (WHERE b.status = 'cancelled')::int AS cancellations,
         COALESCE(SUM(s.price) FILTER (WHERE ${VISIT_SQL}), 0) AS total_spent,
         MAX(b.booking_start_utc) FILTER (WHERE ${VISIT_SQL}) AS last_visit,
         MIN(b.booking_start_utc) FILTER (WHERE ${NEXT_APPOINTMENT_SQL}) AS next_appointment,
         MIN(b.booking_start_utc) AS first_booking
       FROM bookings b
       LEFT JOIN services s ON s.id = b.service_id
       WHERE b.client_id = $1 AND b.tenant_id = $2`,
      [clientId, tenantId]
    ),
    db.query(
      `SELECT b.id, b.booking_start_utc, b.booking_end_utc, b.status,
              s.id AS service_id, s.name AS service_name, s.price,
              st.name AS staff_name,
              (SELECT COUNT(*)::int FROM client_notes n
                WHERE n.booking_id = b.id AND n.tenant_id = b.tenant_id) AS note_count
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN staff st ON st.id = b.staff_id
       WHERE b.client_id = $1 AND b.tenant_id = $2`,
      [clientId, tenantId]
    ),
    db.query(
      `SELECT n.id, n.body, n.created_at, n.updated_at, n.pinned, n.author_staff_id,
              n.booking_id, n.service_id,
              st.name AS author_name, s.name AS service_name, b.booking_start_utc
       FROM client_notes n
       LEFT JOIN staff st ON st.id = n.author_staff_id AND st.tenant_id = n.tenant_id
       LEFT JOIN services s ON s.id = n.service_id AND s.tenant_id = n.tenant_id
       LEFT JOIN bookings b ON b.id = n.booking_id AND b.tenant_id = n.tenant_id
       WHERE n.tenant_id = $1 AND n.client_id = $2
       ORDER BY n.pinned DESC, n.created_at DESC`,
      [tenantId, clientId]
    ),
    db.query(
      `SELECT id, name FROM services WHERE tenant_id = $1 ORDER BY name`,
      [tenantId]
    ),
  ]);

  const stats = statsResult.rows[0];
  return {
    client,
    stats: {
      visits: Number(stats.visits),
      no_shows: Number(stats.no_shows),
      cancellations: Number(stats.cancellations),
      total_spent: Number(stats.total_spent),
      last_visit: stats.last_visit,
      next_appointment: stats.next_appointment,
      first_booking: stats.first_booking,
    },
    bookings: bookingsResult.rows.map((row) => ({
      ...row,
      price: Number(row.price),
      note_count: Number(row.note_count),
    })),
    notes: notesResult.rows,
    services: servicesResult.rows,
  };
}
