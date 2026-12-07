import { salonLocalParts } from "@/lib/timezone";

/**
 * Shared by the customers list, the customer detail page, and the status tabs.
 *
 * Visit: status = 'completed', or status = 'confirmed' and booking_end_utc is
 * already in the past. Future bookings, cancellations, no-shows, and pending
 * bookings are not visits.
 * Next appointment: earliest booking whose start is still in the future and
 * whose status is confirmed or pending.
 * Last visit: the latest visit only. A future booking is never a last visit,
 * so the list never shows a negative "days ago".
 * Total spent: sum of services.price over visits. Bookings do not store a
 * price snapshot, so a later price edit changes historical spend.
 * No-show: status = 'no_show'. Cancellation: status = 'cancelled'.
 *
 * Standing, first match wins:
 *   no last visit → New
 *   spent >= 500 or visits >= 10 → VIP
 *   last visit is 60 or more salon-local calendar days ago → At risk
 *   visits <= 1 → New
 *   otherwise → Regular
 *
 * The "New this month" stat card counts clients created in the current
 * salon-local month. It is not the New tab.
 */
export const VISIT_SQL =
  "(b.status = 'completed' OR (b.status = 'confirmed' AND b.booking_end_utc < now()))";

export const NEXT_APPOINTMENT_SQL =
  "(b.booking_start_utc > now() AND b.status IN ('confirmed', 'pending'))";

export type ClientStanding = "New" | "VIP" | "Regular" | "At Risk";

export function ymdInZone(instant: Date, ianaZone: string): string {
  const parts = salonLocalParts(instant, ianaZone);
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  return `${parts.year}-${month}-${day}`;
}

/** Salon-local calendar days from `instant` to `now`. Negative means `instant` is still ahead. */
export function signedCalendarDaysAgo(
  instant: Date,
  ianaZone: string,
  now: Date = new Date()
): number {
  const [year, month, day] = ymdInZone(instant, ianaZone).split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = ymdInZone(now, ianaZone)
    .split("-")
    .map(Number);
  const visitUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(todayYear, todayMonth - 1, todayDay);
  return Math.round((todayUtc - visitUtc) / 86_400_000);
}

export function isVisit(
  status: string,
  bookingEndUtc: Date,
  now: Date = new Date()
): boolean {
  return (
    status === "completed" || (status === "confirmed" && bookingEndUtc < now)
  );
}

export function isNextAppointment(
  status: string,
  bookingStartUtc: Date,
  now: Date = new Date()
): boolean {
  return (
    bookingStartUtc > now && (status === "confirmed" || status === "pending")
  );
}

export function clientStanding(input: {
  visits: number;
  totalSpent: number;
  lastVisit: Date | null;
  zone: string;
  now?: Date;
}): ClientStanding {
  if (!input.lastVisit) return "New";
  if (input.totalSpent >= 500 || input.visits >= 10) return "VIP";
  const days = signedCalendarDaysAgo(
    input.lastVisit,
    input.zone,
    input.now ?? new Date()
  );
  if (days >= 60) return "At Risk";
  if (input.visits <= 1) return "New";
  return "Regular";
}

export type HistoryStatus =
  | "completed"
  | "no_show"
  | "cancelled"
  | "upcoming"
  | "pending";

export function historyStatus(input: {
  status: string;
  bookingStartUtc: Date;
  bookingEndUtc: Date;
  now?: Date;
}): HistoryStatus {
  const now = input.now ?? new Date();
  if (input.status === "cancelled") return "cancelled";
  if (input.status === "no_show") return "no_show";
  if (isVisit(input.status, input.bookingEndUtc, now)) return "completed";
  if (isNextAppointment(input.status, input.bookingStartUtc, now)) {
    return "upcoming";
  }
  if (input.status === "pending") return "pending";
  return "upcoming";
}

export function noteWasEdited(createdAt: Date, updatedAt: Date): boolean {
  return updatedAt.getTime() - createdAt.getTime() > 1000;
}

export function isValidClientEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Birthday is a calendar date, stored as YYYY-MM-DD, not an instant. */
export function cleanBirthday(value: unknown): string | null | "invalid" {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "invalid";
  }
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return "invalid";
  }
  return value;
}

export function cleanClientInfo(value: unknown): string | null | "invalid" {
  if (value == null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 280) return "invalid";
  return trimmed;
}
