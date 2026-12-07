import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { hasBillingEntitlement } from "@/lib/tenant-access";

/**
 * Routes that are always accessible regardless of trial/subscription status.
 */
const ALWAYS_ALLOWED = [
  "/login",
  "/signup",
  "/verify-email",
  "/reset-password",
  "/forgot-password",
  "/pricing",
  "/settings/billing",
  "/api/auth",
  "/api/stripe",
  "/api/webhooks",
  "/api/signup",
  "/api/billing",
];

function isAlwaysAllowed(pathname: string) {
  return ALWAYS_ALLOWED.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Forward the request, and carry `?preview=` as a request header the
 * booking layout can read. The inbound header is stripped first so a
 * client cannot set it themselves. Authorization still happens in
 * `isAdminWebsitePreview` (admin session or a signed token).
 */
function continueRequest(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete("x-website-preview");
  const preview = request.nextUrl.searchParams.get("preview");
  if (preview) headers.set("x-website-preview", preview);
  return NextResponse.next({ request: { headers } });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Only gate dashboard routes — skip public/api/auth paths
  if (isAlwaysAllowed(pathname)) {
    return continueRequest(request);
  }

  // Only enforce on dashboard (not admin, not public booking pages)
  const isDashboard =
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/_next") &&
    !pathname.startsWith("/favicon");

  if (!isDashboard) {
    return continueRequest(request);
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  // Not logged in → let NextAuth handle the redirect
  if (!token || token.isAdmin) {
    return continueRequest(request);
  }

  const slug = token.slug as string | undefined;
  if (!slug) return continueRequest(request);

  // Fetch tenant status — lightweight query (slug is indexed)
  const result = await pool.query(
    `SELECT tenant_status, trial_ends_at, stripe_subscription_id, website_status
       FROM tenants WHERE slug = $1`,
    [slug]
  );

  const tenant = result.rows[0] as {
    tenant_status: string;
    trial_ends_at: string | null;
    stripe_subscription_id: string | null;
    website_status: string | null;
  } | undefined;

  if (!tenant) return continueRequest(request);

  if (hasBillingEntitlement(tenant)) {
    return continueRequest(request);
  }

  // No live trial / paid sub — send owner to billing.
  const url = request.nextUrl.clone();
  url.pathname = "/settings/billing";
  if (tenant.tenant_status === "suspended") {
    url.searchParams.set("suspended", "1");
  } else {
    url.searchParams.set("expired", "1");
  }
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    /*
     * Match all routes except:
     * - _next/static, _next/image (Next.js internals)
     * - favicon.ico
     * - public booking subdomains (handled separately via x-tenant-slug header)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
