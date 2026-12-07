/**
 * SoloHub demo-call slot helpers (Europe/Amsterdam via DEFAULT_FALLBACK_TIMEZONE).
 * Past slots (now + buffer) are not offered and must be rejected by the API.
 */
import {
  DEFAULT_FALLBACK_TIMEZONE,
  wallClockToUtc,
} from "@/lib/timezone";

export const DEMO_TIMEZONE = DEFAULT_FALLBACK_TIMEZONE;

/** Do not offer/accept slots that start sooner than this. */
export const DEMO_SLOT_LEAD_MS = 60 * 60 * 1000;

export const DEMO_SLOT_OPTIONS = [
  { value: "09:00", label: "09:00" },
  { value: "09:30", label: "09:30" },
  { value: "10:00", label: "10:00" },
  { value: "11:30", label: "11:30" },
  { value: "13:00", label: "13:00" },
  { value: "14:30", label: "14:30" },
  { value: "16:00", label: "16:00" },
] as const;

export function demoSlotUtc(dateYmd: string, timeHm: string): Date {
  return wallClockToUtc(dateYmd, timeHm, DEMO_TIMEZONE);
}

export function isDemoSlotInPast(
  dateYmd: string,
  timeHm: string,
  now: Date = new Date(),
  leadMs: number = DEMO_SLOT_LEAD_MS
): boolean {
  const start = demoSlotUtc(dateYmd, timeHm);
  return start.getTime() < now.getTime() + leadMs;
}

export function meetingProviderLabel(meetingLink: string | null | undefined): string {
  const link = (meetingLink ?? "").toLowerCase();
  if (link.includes("meet.jit.si") || link.includes("jitsi")) {
    return "Jitsi video call — link in your confirmation email";
  }
  if (link.includes("meet.google.com")) {
    return "Google Meet — link in your confirmation email";
  }
  if (link.includes("zoom.us")) {
    return "Zoom — link in your confirmation email";
  }
  return "Video call link in your confirmation email";
}
