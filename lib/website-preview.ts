import { requireAdmin } from "@/lib/auth/require-admin";
import { createHmac, timingSafeEqual } from "crypto";
import { headers } from "next/headers";

/** How long an admin "Preview site" link stays valid. */
export const WEBSITE_PREVIEW_TTL_MS = 15 * 60 * 1000;

const PREVIEW_HEADER = "x-website-preview";

export function isPreviewableWebsiteStatus(
  status: string | null | undefined
): boolean {
  return status === "draft" || status === "pending_approval";
}

/**
 * Mint `slug.exp.sig` for the admin preview redirect.
 * The admin session is checked before this is called. The tenant host
 * verifies the signature so the link works when the login cookie is not
 * sent to `{slug}.localhost`.
 */
export function signWebsitePreview(
  slug: string,
  secret: string,
  now = Date.now()
): string {
  const exp = now + WEBSITE_PREVIEW_TTL_MS;
  const payload = `${slug}.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyWebsitePreview(
  token: string,
  slug: string,
  secret: string,
  now = Date.now()
): boolean {
  if (!secret || !token || !slug) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [tokenSlug, expRaw, sig] = parts;
  if (tokenSlug !== slug) return false;
  if (!/^\d+$/.test(expRaw)) return false;
  const exp = Number(expRaw);
  if (exp < now) return false;

  const expected = createHmac("sha256", secret)
    .update(`${tokenSlug}.${expRaw}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * True only for an unpublished site when the request asked for a preview
 * and that request is an admin: either `?preview=1` with an admin session
 * on this host, or a signed preview token minted after an admin check.
 */
export async function isAdminWebsitePreview(
  websiteStatus: string | null | undefined,
  slug: string
): Promise<boolean> {
  if (!isPreviewableWebsiteStatus(websiteStatus)) return false;

  const hdr = await headers();
  const preview = hdr.get(PREVIEW_HEADER);
  if (!preview) return false;

  if (preview === "1") {
    const guard = await requireAdmin();
    return !guard.error;
  }

  return verifyWebsitePreview(
    preview,
    slug,
    process.env.NEXTAUTH_SECRET ?? ""
  );
}
