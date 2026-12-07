import BookingProgress from "@/components/booking/BookingProgress";
import TimeSlotPicker from "@/components/booking/TimeSlotPicker";
import pool from "@/lib/db";
import { bcp47ForLocale } from "@/lib/i18n/locale-format";
import { getServerTranslations } from "@/lib/i18n/server";
import { bookableServiceSql } from "@/lib/services/bookable";
import { getTenant } from "@/lib/tenant";
import {
  DEFAULT_FALLBACK_TIMEZONE,
  isValidIanaTimezone,
  todayInZone,
} from "@/lib/timezone";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

// Mid-flow form step — not a landing page. Belt-and-suspenders with robots.ts.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ChooseTimePage({
  searchParams,
}: {
  searchParams: Promise<{
    service?: string;
    staff?: string;
    conflict?: string;
  }>;
}) {
  const { locale, t } = await getServerTranslations();
  const tenant = await getTenant();
  if (!tenant) notFound();

  const { service, staff, conflict } = await searchParams;
  const brand = tenant.primary_color ?? 'var(--color-brand-600)';
  const salonZone =
    tenant.iana_timezone && isValidIanaTimezone(tenant.iana_timezone)
      ? tenant.iana_timezone
      : DEFAULT_FALLBACK_TIMEZONE;
  const salonTodayYmd = todayInZone(salonZone);

  const [serviceResult, staffResult] = await Promise.all([
    pool.query(
      `SELECT * FROM services WHERE id = $1 AND tenant_id = $2 AND ${bookableServiceSql()}`,
      [service, tenant.id]
    ),
    pool.query(`SELECT * FROM staff WHERE id = $1 AND tenant_id = $2`, [
      staff,
      tenant.id,
    ]),
  ]);

  const selectedService = serviceResult.rows[0];
  const selectedStaff = staffResult.rows[0];
  if (!selectedService || !selectedStaff) notFound();

  return (
    <div className="min-h-screen bg-ink-50">
      <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 sm:py-10 md:py-12">
        <a
          href={`/book/staff?service=${service}`}
          className="mb-6 inline-flex min-h-10 items-center gap-1.5 text-sm text-ink-500 no-underline sm:mb-8"
        >
          {t.booking.back}
        </a>

        <BookingProgress
          step={3}
          brand={brand}
          progressLabels={t.booking.progress}
        />

        <div className="mb-8 text-center sm:mb-10 md:mb-12">
          <h1 className="text-balance text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl md:text-[40px]">
            {t.booking.chooseTimeTitle}
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-500 sm:text-base">
            <span className="text-ink-700">{selectedService.name}</span>{" "}
            <span className="text-ink-400">{t.booking.withStaff}</span>{" "}
            <span className="text-ink-700">{selectedStaff.name}</span>
          </p>
        </div>

        <TimeSlotPicker
          service={service!}
          staff={staff!}
          brand={brand}
          picker={t.booking.timePicker}
          localeTag={bcp47ForLocale(locale)}
          salonZone={salonZone}
          salonTodayYmd={salonTodayYmd}
          conflictNotice={
            conflict === "1"
              ? "That time was just taken. Please pick another slot."
              : null
          }
        />
      </div>
    </div>
  );
}
