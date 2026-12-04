import { authOptions } from "@/lib/auth-options";
import {
  OWNER_TENANT_SELECT,
  PUBLIC_TENANT_SELECT,
} from "@/lib/auth/tenant-select";
import pool from "@/lib/db";
import { slugFromHost } from "@/lib/main-site";
import { Tenant } from "@/types/tenant";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { headers } from "next/headers";

/**
 * Page-level tenant lookup (server components / layouts).
 *
 * API routes must NOT use this: owner APIs use `requireOwnerTenant()`, public
 * APIs use `getPublicTenant()`, admin APIs use `requireAdmin()`.
 *
 * Resolution order:
 *  1. Host subdomain (`<slug>.solohub.nl`) — public booking pages.
 *  2. session.slug from the signed-in JWT (dashboard on the apex).
 *  3. DEV_TENANT_SLUG (development only).
 *
 * The client-controlled `x-tenant-slug` header is intentionally NOT honoured.
 *
 * Columns: never `SELECT *` and never `password_hash`. Owner columns (Stripe
 * IDs, owner contact) are only selected when the resolved tenant is the
 * signed-in owner's own tenant; everyone else gets the public column list.
 */
export async function getTenant(): Promise<Tenant | null> {
  const headersList = await headers();
  const host =
    headersList.get("x-forwarded-host") ?? headersList.get("host") ?? null;
  const hostSlug = slugFromHost(host);

  const session = (await getServerSession(authOptions)) as
    | (Session & {
        isStaff?: boolean;
        isAdmin?: boolean;
        tenantId?: string;
      })
    | null;

  let slug: string | null = null;

  if (hostSlug) {
    slug = hostSlug;
  } else if (session?.slug && !session.isAdmin && !session.isStaff) {
    slug = session.slug;
  } else if (process.env.NODE_ENV === "development") {
    slug = process.env.DEV_TENANT_SLUG ?? null;
  }

  if (!slug) return null;

  const publicResult = await pool.query(
    `SELECT ${PUBLIC_TENANT_SELECT} FROM tenants WHERE slug = $1`,
    [slug]
  );
  const publicTenant = publicResult.rows[0] as Tenant | undefined;
  if (!publicTenant) return null;

  const isOwnTenant =
    Boolean(session?.tenantId) &&
    session?.tenantId === publicTenant.id &&
    !session?.isAdmin &&
    !session?.isStaff;
  if (!isOwnTenant) return publicTenant;

  const ownerResult = await pool.query(
    `SELECT ${OWNER_TENANT_SELECT} FROM tenants WHERE id = $1`,
    [publicTenant.id]
  );
  return (ownerResult.rows[0] as Tenant | undefined) ?? publicTenant;
}

export function canAccessPublicWebsite(
  tenant: Pick<Tenant, "website_status" | "tenant_status" | "trial_ends_at">
): boolean {
  if (tenant.website_status !== "published") {
    return false;
  }
  if (tenant.tenant_status === "active") {
    return true;
  }
  if (tenant.tenant_status === "trial" && tenant.trial_ends_at) {
    return new Date(tenant.trial_ends_at) > new Date();
  }
  return false;
}
