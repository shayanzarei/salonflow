import { cleanClientEmail } from "@/lib/clients";
import { normalizePhoneInput } from "@/lib/phone";

/**
 * Grouping rules for migration 024. The SQL is what actually runs; this
 * function is the same rule so a second pass over already-linked bookings
 * creates nothing new.
 *
 * Email wins over phone. Bookings with neither get their own client.
 * The latest booking (by `at`) supplies the name and phone.
 */
export type BackfillBooking = {
  id: string;
  tenantId: string;
  name: string;
  email: string | null;
  phone: string | null;
  at: string;
};

export type PlannedClient = {
  key: string;
  tenantId: string;
  name: string;
  email: string | null;
  phone: string | null;
  bookingIds: string[];
};

export function planClientBackfill(bookings: BackfillBooking[]): PlannedClient[] {
  const sorted = [...bookings].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const clients: PlannedClient[] = [];
  const byEmail = new Map<string, PlannedClient>();
  const byPhone = new Map<string, PlannedClient>();

  for (const booking of sorted) {
    const email = cleanClientEmail(booking.email);
    const phone = normalizePhoneInput(booking.phone);
    if (email) {
      const key = `${booking.tenantId}|email|${email.toLowerCase()}`;
      let client = byEmail.get(key);
      if (!client) {
        client = {
          key,
          tenantId: booking.tenantId,
          name: booking.name,
          email,
          phone,
          bookingIds: [],
        };
        byEmail.set(key, client);
        clients.push(client);
      }
      client.bookingIds.push(booking.id);
      continue;
    }
    if (phone) {
      const key = `${booking.tenantId}|phone|${phone}`;
      let client = byPhone.get(key);
      if (!client) {
        client = {
          key,
          tenantId: booking.tenantId,
          name: booking.name,
          email: null,
          phone,
          bookingIds: [],
        };
        byPhone.set(key, client);
        clients.push(client);
      }
      client.bookingIds.push(booking.id);
      continue;
    }
    clients.push({
      key: `${booking.tenantId}|lone|${booking.id}`,
      tenantId: booking.tenantId,
      name: booking.name,
      email: null,
      phone: null,
      bookingIds: [booking.id],
    });
  }

  return clients;
}
