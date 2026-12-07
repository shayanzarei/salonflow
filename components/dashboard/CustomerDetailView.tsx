import ClientDetailHeader from "@/components/dashboard/ClientDetailHeader";
import ClientNotesPanel, {
  type ClientNoteItem,
} from "@/components/dashboard/ClientNotesPanel";
import ClientProfileCard from "@/components/dashboard/ClientProfileCard";
import { Card } from "@/components/ds/Card";
import type { ClientRecord } from "@/lib/client-record";
import {
  clientStanding,
  historyStatus,
  isNextAppointment,
  noteWasEdited,
  signedCalendarDaysAgo,
  type HistoryStatus,
} from "@/lib/client-stats";
import { formatEUR } from "@/lib/format-currency";
import { fillTemplate } from "@/lib/i18n/interpolate";
import type { Translations } from "@/lib/i18n/translations";
import { formatInZone } from "@/lib/timezone";
import Link from "next/link";

const HISTORY_PAGE_SIZE = 20;

function monthLabel(instant: Date, zone: string, locale: string) {
  return formatInZone(instant, zone, { month: "long", year: "numeric" }, locale);
}

function whenLabel(instant: Date, zone: string, locale: string, hour24: boolean) {
  return formatInZone(
    instant,
    zone,
    {
      dateStyle: "medium",
      timeStyle: "short",
      ...(hour24 ? { hourCycle: "h23" } : {}),
    },
    locale
  );
}

function relativeLabel(
  instant: Date,
  zone: string,
  copy: Translations["dashboard"]["customers"]
) {
  const days = signedCalendarDaysAgo(instant, zone);
  if (days < 0) return "";
  if (days === 0) return copy.today;
  if (days === 1) return copy.oneDayAgo;
  return fillTemplate(copy.daysAgoTemplate, { n: days });
}

function statusText(
  status: HistoryStatus,
  copy: Translations["dashboard"]["customers"]
) {
  switch (status) {
    case "completed":
      return copy.statusCompleted;
    case "no_show":
      return copy.statusNoShow;
    case "cancelled":
      return copy.statusCancelled;
    case "pending":
      return copy.statusPending;
    default:
      return copy.statusUpcoming;
  }
}

function birthdayLabel(ymd: string | null, locale: string) {
  if (!ymd) return null;
  const [year, month, day] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

export default function CustomerDetailView({
  record,
  zone,
  locale,
  dateLocale,
  copy,
  brand,
  editing,
  historyPage,
  mode,
  staffId = null,
}: {
  record: ClientRecord;
  zone: string;
  locale: string;
  dateLocale: string;
  copy: Translations["dashboard"]["customers"];
  brand: string;
  editing: boolean;
  historyPage: number;
  mode: "owner" | "staff";
  staffId?: string | null;
}) {
  const hour24 = locale === "nl";
  const sinceInstant = record.stats.first_booking
    ? new Date(record.stats.first_booking)
    : new Date(record.client.created_at);
  const standing = clientStanding({
    visits: record.stats.visits,
    totalSpent: record.stats.total_spent,
    lastVisit: record.stats.last_visit ? new Date(record.stats.last_visit) : null,
    zone,
  });
  const standingLabel =
    standing === "VIP"
      ? copy.statusVip
      : standing === "At Risk"
        ? copy.statusAtRisk
        : standing === "New"
          ? copy.statusNew
          : copy.statusRegular;

  const notes: ClientNoteItem[] = record.notes.map((note) => ({
    id: note.id,
    body: note.body,
    createdLabel: whenLabel(new Date(note.created_at), zone, dateLocale, hour24),
    relativeLabel: relativeLabel(new Date(note.created_at), zone, copy),
    edited: noteWasEdited(new Date(note.created_at), new Date(note.updated_at)),
    pinned: note.pinned,
    authorName: note.author_name ?? copy.authorOwner,
    authorStaffId: note.author_staff_id,
    bookingId: note.booking_id,
    serviceId: note.service_id,
    serviceName: note.service_name,
    visitLabel: note.booking_start_utc
      ? whenLabel(new Date(note.booking_start_utc), zone, dateLocale, hour24)
      : null,
  }));

  const now = new Date();
  const ordered = [...record.bookings].sort((a, b) => {
    const aNext = isNextAppointment(a.status, new Date(a.booking_start_utc), now);
    const bNext = isNextAppointment(b.status, new Date(b.booking_start_utc), now);
    if (aNext !== bNext) return aNext ? -1 : 1;
    const aTime = new Date(a.booking_start_utc).getTime();
    const bTime = new Date(b.booking_start_utc).getTime();
    return aNext ? aTime - bTime : bTime - aTime;
  });
  const pageCount = Math.max(1, Math.ceil(ordered.length / HISTORY_PAGE_SIZE));
  const page = Math.min(Math.max(historyPage, 1), pageCount);
  const history = ordered.slice((page - 1) * HISTORY_PAGE_SIZE, page * HISTORY_PAGE_SIZE);
  const average =
    record.stats.visits > 0 ? record.stats.total_spent / record.stats.visits : 0;

  function historyHref(nextPage: number) {
    const params = new URLSearchParams();
    if (editing) params.set("edit", "1");
    if (nextPage > 1) params.set("h", String(nextPage));
    const query = params.toString();
    return query ? `?${query}` : "";
  }

  return (
    <div className="min-w-0 overflow-x-hidden">
      <ClientDetailHeader
        clientId={record.client.id}
        name={record.client.name}
        sinceLabel={fillTemplate(copy.clientSinceTemplate, {
          when: monthLabel(sinceInstant, zone, dateLocale),
        })}
        status={standing}
        statusLabel={standingLabel}
        brand={brand}
        editing={editing}
        backHref={mode === "owner" ? "/customers" : "/staff-portal"}
        showActions={mode === "owner"}
      />

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <ClientProfileCard
          clientId={record.client.id}
          name={record.client.name}
          email={record.client.email}
          phone={record.client.phone}
          birthday={record.client.birthday}
          birthdayLabel={birthdayLabel(record.client.birthday, dateLocale)}
          clientInfo={record.client.client_info}
          editing={mode === "owner" && editing}
          stats={{
            visits: record.stats.visits,
            noShows: record.stats.no_shows,
            cancellations: record.stats.cancellations,
            spentLabel: formatEUR(record.stats.total_spent),
            averageLabel: formatEUR(average),
            nextLabel: record.stats.next_appointment
              ? whenLabel(new Date(record.stats.next_appointment), zone, dateLocale, hour24)
              : null,
          }}
        />

        <div className="flex min-w-0 flex-col gap-5">
          <Card variant="outlined" className="min-w-0">
            <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.notesTitle}</h2>
            <ClientNotesPanel
              clientId={record.client.id}
              notes={notes}
              bookings={record.bookings.map((booking) => ({
                id: booking.id,
                label: `${whenLabel(new Date(booking.booking_start_utc), zone, dateLocale, hour24)} · ${booking.service_name}`,
              }))}
              services={record.services.map((service) => ({
                id: service.id,
                label: service.name,
              }))}
              canModerate={mode === "owner"}
              currentStaffId={staffId}
            />
          </Card>

          <Card variant="outlined" className="min-w-0">
            <h2 className="mb-3 text-body font-semibold text-ink-900">{copy.bookingHistory}</h2>
            {history.length === 0 ? (
              <p className="text-body-sm text-ink-500">{copy.noVisits}</p>
            ) : (
              <ul className="flex flex-col">
                {history.map((booking) => {
                  const key = historyStatus({
                    status: booking.status,
                    bookingStartUtc: new Date(booking.booking_start_utc),
                    bookingEndUtc: new Date(booking.booking_end_utc),
                    now,
                  });
                  const row = (
                    <>
                      <span className="min-w-0">
                        <span className="block font-medium text-ink-900">
                          {whenLabel(new Date(booking.booking_start_utc), zone, dateLocale, hour24)}
                        </span>
                        <span className="block text-caption text-ink-500">
                          {booking.service_name} · {booking.staff_name}
                          {booking.note_count > 0
                            ? ` · ${fillTemplate(
                                booking.note_count === 1
                                  ? copy.notesCountOne
                                  : copy.notesCountMany,
                                { n: booking.note_count }
                              )}`
                            : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold text-ink-900">
                          {formatEUR(booking.price)}
                        </span>
                        <span className="block text-caption text-ink-500">{statusText(key, copy)}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={booking.id} className="border-b border-ink-100 py-3 text-body-sm last:border-b-0">
                      {mode === "owner" ? (
                        <Link
                          href={`/bookings/${booking.id}`}
                          className="flex items-start justify-between gap-3 text-inherit no-underline"
                        >
                          {row}
                        </Link>
                      ) : (
                        <div className="flex items-start justify-between gap-3">{row}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {pageCount > 1 ? (
              <div className="mt-3 flex items-center justify-between text-caption">
                {page > 1 ? (
                  <Link href={historyHref(page - 1)} className="font-semibold text-brand-700 no-underline">
                    ‹
                  </Link>
                ) : (
                  <span className="text-ink-300">‹</span>
                )}
                <span className="text-ink-500">
                  {page} / {pageCount}
                </span>
                {page < pageCount ? (
                  <Link href={historyHref(page + 1)} className="font-semibold text-brand-700 no-underline">
                    ›
                  </Link>
                ) : (
                  <span className="text-ink-300">›</span>
                )}
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}
