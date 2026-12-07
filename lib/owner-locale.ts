import type { Locale } from "@/lib/i18n/translations";
import { DEFAULT_LOCALE, LOCALES } from "@/lib/i18n/translations";

/**
 * Resolve en/nl for owner-facing SoloHub emails.
 * Prefer an explicit cookie/UI locale when the owner just acted; otherwise
 * infer from the salon's IANA zone (NL/BE → nl).
 */
export function resolveOwnerLocale(opts: {
  cookieLocale?: string | null;
  ianaTimezone?: string | null;
}): Locale {
  const raw = opts.cookieLocale?.trim().toLowerCase();
  if (raw && (LOCALES as string[]).includes(raw)) {
    return raw as Locale;
  }

  const zone = opts.ianaTimezone?.trim() ?? "";
  if (
    zone === "Europe/Amsterdam" ||
    zone === "Europe/Brussels" ||
    zone.startsWith("Europe/Amsterdam") ||
    zone.startsWith("Europe/Brussels")
  ) {
    return "nl";
  }

  return DEFAULT_LOCALE;
}

/** Public booking URL for a tenant slug (local or production). */
export function publicTenantSiteUrl(slug: string): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.solohub.nl").replace(
    /\/$/,
    ""
  );
  try {
    const u = new URL(appUrl);
    if (u.hostname === "localhost" || u.hostname.endsWith(".localhost")) {
      return `${u.protocol}//${slug}.localhost${u.port ? `:${u.port}` : ""}`;
    }
  } catch {
    // fall through
  }
  return `https://${slug}.solohub.nl`;
}

export function dashboardAppUrl(path = "/dashboard"): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.solohub.nl").replace(
    /\/$/,
    ""
  );
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${appUrl}${normalized}`;
}
