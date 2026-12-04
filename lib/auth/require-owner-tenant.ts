/**
 * requireOwnerTenant — salon-owner API/page guard.
 *
 * Tenant identity comes ONLY from session.tenantId. Never reads x-tenant-slug,
 * Host, or tenant_id from body/form. Staff sessions are rejected with 403.
 */

import { authOptions } from "@/lib/auth-options";
import {
  OWNER_TENANT_SELECT,
  type OwnerTenant,
} from "@/lib/auth/tenant-select";
import pool from "@/lib/db";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";

export type OwnerSession = Session & {
  isStaff: boolean;
  isAdmin: boolean;
  tenantId: string;
  slug: string;
  staffId: string | null;
};

export type OwnerTenantGuard =
  | { error: NextResponse; session?: never; tenant?: never }
  | { error?: never; session: OwnerSession; tenant: OwnerTenant };

export async function requireOwnerTenant(): Promise<OwnerTenantGuard> {
  const session = (await getServerSession(authOptions)) as OwnerSession | null;

  if (!session?.tenantId) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (session.isStaff === true) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: staff accounts cannot perform this action" },
        { status: 403 }
      ),
    };
  }

  // Admins operate via requireAdmin + explicit tenant targeting, not owner APIs.
  if (session.isAdmin === true) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: use admin APIs for cross-tenant actions" },
        { status: 403 }
      ),
    };
  }

  const result = await pool.query(
    `SELECT ${OWNER_TENANT_SELECT} FROM tenants WHERE id = $1`,
    [session.tenantId]
  );
  const tenant = result.rows[0] as OwnerTenant | undefined;

  if (!tenant) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { session, tenant };
}
