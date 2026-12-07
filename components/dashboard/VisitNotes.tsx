"use client";

import ClientNotesPanel, {
  type ClientNoteItem,
} from "@/components/dashboard/ClientNotesPanel";
import { noteWasEdited, signedCalendarDaysAgo } from "@/lib/client-stats";
import { useLocale } from "@/lib/i18n/context";
import { fillTemplate } from "@/lib/i18n/interpolate";
import { bcp47ForLocale } from "@/lib/i18n/locale-format";
import { formatInZone } from "@/lib/timezone";
import { useEffect, useState } from "react";

type ApiNote = {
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
};

export default function VisitNotes({
  clientId,
  bookingId,
  serviceId,
  serviceName,
  visitLabel,
  staffId,
  tenantZone,
  canModerate,
}: {
  clientId: string;
  bookingId: string;
  serviceId: string;
  serviceName: string;
  visitLabel: string;
  staffId: string | null;
  tenantZone: string;
  canModerate: boolean;
}) {
  const { locale, t } = useLocale();
  const copy = t.dashboard.customers;
  const dateLocale = bcp47ForLocale(locale);
  const [notes, setNotes] = useState<ClientNoteItem[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      const res = await fetch(`/api/client-notes?clientId=${clientId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const payload = (await res.json()) as { notes: ApiNote[] };
      if (!active) return;
      const timeOpts = {
        dateStyle: "medium" as const,
        timeStyle: "short" as const,
        ...(locale === "nl" ? { hourCycle: "h23" as const } : {}),
      };
      setNotes(
        payload.notes.map((note) => {
          const createdAt = new Date(note.created_at);
          const days = signedCalendarDaysAgo(createdAt, tenantZone);
          const relativeLabel =
            days < 0
              ? ""
              : days === 0
                ? copy.today
                : days === 1
                  ? copy.oneDayAgo
                  : fillTemplate(copy.daysAgoTemplate, { n: days });
          return {
            id: note.id,
            body: note.body,
            createdLabel: formatInZone(createdAt, tenantZone, timeOpts, dateLocale),
            relativeLabel,
            edited: noteWasEdited(createdAt, new Date(note.updated_at)),
            pinned: Boolean(note.pinned),
            authorName: note.author_name ?? copy.authorOwner,
            authorStaffId: note.author_staff_id,
            bookingId: note.booking_id,
            serviceId: note.service_id,
            serviceName: note.service_name,
            visitLabel: note.booking_start_utc
              ? formatInZone(new Date(note.booking_start_utc), tenantZone, timeOpts, dateLocale)
              : null,
          };
        })
      );
    }
    void load();
    return () => {
      active = false;
    };
  }, [clientId, tenantZone, dateLocale, locale, copy.authorOwner, copy.today, copy.oneDayAgo, copy.daysAgoTemplate]);

  return (
    <ClientNotesPanel
      clientId={clientId}
      notes={notes}
      bookings={[{ id: bookingId, label: visitLabel }]}
      services={[{ id: serviceId, label: serviceName }]}
      defaultBookingId={bookingId}
      defaultServiceId={serviceId}
      canModerate={canModerate}
      currentStaffId={staffId}
      initialLimit={5}
    />
  );
}
