/**
 * getPublicTenant — resolve the salon for public website / public booking only.
 *
 * Slug sources (never session, never body/form, never client x-tenant-slug):
 *   1. Host subdomain (`{slug}.solohub.nl`) via host / x-forwarded-host
 *   2. DEV_TENANT_SLUG in development only (apex localhost)
 *
 * Returns an explicit safe column list — never password_hash, Stripe IDs, or
 * is_admin. This function is NOT an auth boundary.
 */

import {
  PUBLIC_TENANT_SELECT,
  type PublicTenant,
} from "@/lib/auth/tenant-select";
import pool from "@/lib/db";
import { slugFromHost } from "@/lib/main-site";
import { headers } from "next/headers";

export async function getPublicTenant(): Promise<PublicTenant | null> {
  const headersList = await headers();
  const host =
    headersList.get("x-forwarded-host") ?? headersList.get("host") ?? null;
  const hostSlug = slugFromHost(host);

  let slug: string | null = hostSlug;
  if (!slug && process.env.NODE_ENV === "development") {
    slug = process.env.DEV_TENANT_SLUG ?? null;
  }

  if (!slug) return null;

  const result = await pool.query(
    `SELECT ${PUBLIC_TENANT_SELECT} FROM tenants WHERE slug = $1`,
    [slug]
  );

  return (result.rows[0] as PublicTenant | undefined) ?? null;
}
