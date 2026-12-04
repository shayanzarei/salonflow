import pool from '@/lib/db';
import { demoBookingReminderEmail } from '@/lib/emails/demo-booking-reminder';
import { bookingReminderEmail } from '@/lib/emails/booking-reminder';
import { reviewRequestEmail } from '@/lib/emails/review-request';
import { sendEmail } from '@/lib/emails/send';
import { inngest } from '@/lib/inngest';

type BookingReminderRow = {
  id: string;
  client_name: string;
  client_email: string;
  service_name: string;
  staff_name: string;
  salon_name: string;
  salon_address: string | null;
  salon_slug: string;
  /** UTC start; filter + display source (never legacy booked_at). */
  booking_start_utc: string;
  /** UTC end; review requests key off this so long services aren't mid-appointment. */
  booking_end_utc: string;
  /** Provider's IANA zone, denormalised onto the booking. */
  provider_iana_timezone: string;
  cancellation_token: string;
  review_token: string;
  price: string | number;
};

export const sendBookingReminders = inngest.createFunction(
  {
    id: 'send-booking-reminders',
    name: 'Send booking reminders',
    triggers: [{ cron: '*/5 * * * *' }],
  },
  async () => {
    const now = new Date();

    // 48hr window
    const twoDaysFrom = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const twoDayWindowStart = new Date(twoDaysFrom.getTime() - 2 * 60 * 60 * 1000);
    const twoDayWindowEnd = new Date(twoDaysFrom.getTime() + 2 * 60 * 60 * 1000);

    // 24hr window
    const oneDayFrom = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    // 10min window (before demo meeting)
    const tenMinutesFrom = new Date(now.getTime() + 10 * 60 * 1000);
    const tenMinuteWindowStart = new Date(tenMinutesFrom.getTime() - 5 * 60 * 1000);
    const tenMinuteWindowEnd = new Date(tenMinutesFrom.getTime() + 5 * 60 * 1000);

    const oneDayWindowStart = new Date(oneDayFrom.getTime() - 2 * 60 * 60 * 1000);
    const oneDayWindowEnd = new Date(oneDayFrom.getTime() + 2 * 60 * 60 * 1000);

    // 2hr window (before appointment)
    const twoHoursFrom = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const twoHourWindowStart = new Date(twoHoursFrom.getTime() - 30 * 60 * 1000);
    const twoHourWindowEnd = new Date(twoHoursFrom.getTime() + 30 * 60 * 1000);

    // 2hr window AFTER appointment end (for review request)
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const reviewWindowStart = new Date(twoHoursAgo.getTime() - 30 * 60 * 1000);
    const reviewWindowEnd = new Date(twoHoursAgo.getTime() + 30 * 60 * 1000);

    // TZ-01: filter on booking_start_utc (reminders) / booking_end_utc (reviews).
    // Never read legacy booked_at for windowing.
    const reminderQuery = `
      SELECT
        b.id,
        b.client_name,
        b.client_email,
        b.booking_start_utc,
        b.booking_end_utc,
        b.provider_iana_timezone,
        b.cancellation_token,
        b.review_token,
        s.name AS service_name,
        s.price,
        st.name AS staff_name,
        t.name AS salon_name,
        t.address AS salon_address,
        t.slug AS salon_slug
      FROM bookings b
      JOIN services s ON b.service_id = s.id
      JOIN staff st ON b.staff_id = st.id
      JOIN tenants t ON b.tenant_id = t.id
      WHERE b.booking_start_utc BETWEEN $1 AND $2
        AND b.status = 'confirmed'
        AND b.{flag} = false
    `;

    const reviewQuery = `
      SELECT
        b.id,
        b.client_name,
        b.client_email,
        b.booking_start_utc,
        b.booking_end_utc,
        b.provider_iana_timezone,
        b.cancellation_token,
        b.review_token,
        s.name AS service_name,
        s.price,
        st.name AS staff_name,
        t.name AS salon_name,
        t.address AS salon_address,
        t.slug AS salon_slug
      FROM bookings b
      JOIN services s ON b.service_id = s.id
      JOIN staff st ON b.staff_id = st.id
      JOIN tenants t ON b.tenant_id = t.id
      WHERE b.booking_end_utc BETWEEN $1 AND $2
        AND b.status = 'confirmed'
        AND b.review_sent = false
    `;

    const [twoDayBookings, oneDayBookings, twoHourBookings, reviewBookings] =
      await Promise.all([
        pool.query(
          reminderQuery.replace('{flag}', 'reminder_48h_sent'),
          [twoDayWindowStart, twoDayWindowEnd]
        ),
        pool.query(
          reminderQuery.replace('{flag}', 'reminder_24h_sent'),
          [oneDayWindowStart, oneDayWindowEnd]
        ),
        pool.query(
          reminderQuery.replace('{flag}', 'reminder_2h_sent'),
          [twoHourWindowStart, twoHourWindowEnd]
        ),
        pool.query(reviewQuery, [reviewWindowStart, reviewWindowEnd]),
      ]);

    async function sendReminders(
      bookings: BookingReminderRow[],
      reminderType: '48h' | '24h' | '2h',
      flag: string
    ) {
      for (const booking of bookings) {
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
          reminderType,
          price: Number(booking.price),
          salonTimezone: booking.provider_iana_timezone,
        });

        const sent = await sendEmail({
          to: booking.client_email,
          subject,
          html,
        });
        // TZ-01: only flip the sent flag after a successful send.
        if (sent) {
          await pool.query(
            `UPDATE bookings SET ${flag} = true WHERE id = $1`,
            [booking.id]
          );
        }
      }
    }

    await sendReminders(twoDayBookings.rows, '48h', 'reminder_48h_sent');
    await sendReminders(oneDayBookings.rows, '24h', 'reminder_24h_sent');
    await sendReminders(twoHourBookings.rows, '2h', 'reminder_2h_sent');

    const [demoOneDayBookings, demoTenMinuteBookings] = await Promise.all([
      pool.query(
        `SELECT
           id,
           first_name,
           work_email,
           focus_area,
           scheduled_for,
           duration_mins,
           meeting_link
         FROM demo_bookings
         WHERE scheduled_for BETWEEN $1 AND $2
           AND status IN ('scheduled', 'confirmed')
           AND reminder_24h_sent_at IS NULL`,
        [oneDayWindowStart, oneDayWindowEnd]
      ),
      pool.query(
        `SELECT
           id,
           first_name,
           work_email,
           focus_area,
           scheduled_for,
           duration_mins,
           meeting_link
         FROM demo_bookings
         WHERE scheduled_for BETWEEN $1 AND $2
           AND status IN ('scheduled', 'confirmed')
           AND reminder_10m_sent_at IS NULL`,
        [tenMinuteWindowStart, tenMinuteWindowEnd]
      ),
    ]);

    for (const demo of demoOneDayBookings.rows) {
      const { subject, html } = demoBookingReminderEmail({
        firstName: String(demo.first_name),
        focusArea: String(demo.focus_area),
        scheduledFor: new Date(String(demo.scheduled_for)),
        meetingLink: String(demo.meeting_link),
        durationMins: Number(demo.duration_mins) || 30,
        reminderType: '24h',
      });
      const sent = await sendEmail({
        to: String(demo.work_email),
        subject,
        html,
      });
      if (sent) {
        await pool.query(
          `UPDATE demo_bookings SET reminder_24h_sent_at = NOW() WHERE id = $1`,
          [demo.id]
        );
      }
    }

    for (const demo of demoTenMinuteBookings.rows) {
      const { subject, html } = demoBookingReminderEmail({
        firstName: String(demo.first_name),
        focusArea: String(demo.focus_area),
        scheduledFor: new Date(String(demo.scheduled_for)),
        meetingLink: String(demo.meeting_link),
        durationMins: Number(demo.duration_mins) || 30,
        reminderType: '10m',
      });
      const sent = await sendEmail({
        to: String(demo.work_email),
        subject,
        html,
      });
      if (sent) {
        await pool.query(
          `UPDATE demo_bookings SET reminder_10m_sent_at = NOW() WHERE id = $1`,
          [demo.id]
        );
      }
    }

    // Review requests: keyed off booking_end_utc (window above).
    for (const booking of reviewBookings.rows as BookingReminderRow[]) {
      const { subject, html } = reviewRequestEmail({
        clientName: booking.client_name,
        salonName: booking.salon_name,
        serviceName: booking.service_name,
        staffName: booking.staff_name,
        bookingId: booking.id,
        reviewToken: booking.review_token,
        salonSlug: booking.salon_slug,
      });

      const sent = await sendEmail({
        to: booking.client_email,
        subject,
        html,
      });
      if (sent) {
        await pool.query(
          `UPDATE bookings SET review_sent = true, review_requested_at = NOW() WHERE id = $1`,
          [booking.id]
        );
      }
    }

    return {
      fortyEightHourReminders: twoDayBookings.rows.length,
      oneDayReminders: oneDayBookings.rows.length,
      twoHourReminders: twoHourBookings.rows.length,
      demoOneDayReminders: demoOneDayBookings.rows.length,
      demoTenMinuteReminders: demoTenMinuteBookings.rows.length,
      reviewRequests: reviewBookings.rows.length,
    };
  }
);
