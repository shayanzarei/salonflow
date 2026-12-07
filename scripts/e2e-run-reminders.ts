/**
 * Invoke the same 24h reminder path as jobs/reminder.job.ts without Inngest.
 * Used by Playwright e2e (EMAIL_MODE=log → tmp/outbox).
 *
 *   DATABASE_URL=... EMAIL_MODE=log npx tsx scripts/e2e-run-reminders.ts
 */
import pool from "../lib/db";
import { bookingReminderEmail } from "../lib/emails/booking-reminder";
import { sendEmail } from "../lib/emails/send";

async function main() {
  const now = new Date();
  const oneDayFrom = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const windowStart = new Date(oneDayFrom.getTime() - 2 * 60 * 60 * 1000);
  const windowEnd = new Date(oneDayFrom.getTime() + 2 * 60 * 60 * 1000);

  const { rows } = await pool.query(
    `SELECT
       b.id, b.client_name, b.client_email, b.booking_start_utc,
       b.provider_iana_timezone, b.cancellation_token, b.review_token,
       s.name AS service_name, s.price, st.name AS staff_name,
       t.name AS salon_name, t.address AS salon_address, t.slug AS salon_slug
     FROM bookings b
     JOIN services s ON b.service_id = s.id
     JOIN staff st ON b.staff_id = st.id
     JOIN tenants t ON b.tenant_id = t.id
     WHERE b.booking_start_utc BETWEEN $1 AND $2
       AND b.status = 'confirmed'
       AND b.reminder_24h_sent = false`,
    [windowStart, windowEnd]
  );

  let sent = 0;
  for (const booking of rows) {
    const startInstant = new Date(booking.booking_start_utc);
    const { subject, html } = bookingReminderEmail({
      clientName: booking.client_name,
      salonName: booking.salon_name,
      serviceName: booking.service_name,
      staffName: booking.staff_name,
      bookedAt: startInstant,
      salonAddress: booking.salon_address,
      cancellationToken: booking.cancellation_token,
      bookingId: booking.id,
      salonSlug: booking.salon_slug,
      reminderType: "24h",
      price: Number(booking.price),
      salonTimezone: booking.provider_iana_timezone,
    });
    const ok = await sendEmail({
      to: booking.client_email,
      subject,
      html,
    });
    if (ok) {
      await pool.query(
        `UPDATE bookings SET reminder_24h_sent = true WHERE id = $1`,
        [booking.id]
      );
      sent += 1;
    }
  }

  console.log(JSON.stringify({ matched: rows.length, sent }));
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  try {
    await pool.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
