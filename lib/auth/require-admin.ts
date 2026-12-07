/**
 * requireAdmin — super-admin API guard.
 *
 * Requires a session, then re-checks tenants.is_admin in the database (JWT
 * isAdmin alone is not enough — revoked admins must lose access immediately).
 */

import { authOptions } from "@/lib/auth-options";
import pool from "@/lib/db";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";

export type AdminSession = Session & {
  isStaff: boolean;
  isAdmin: boolean;
  tenantId: string;
  slug: string;
  staffId: string | null;
};

export type AdminGuard =
  | { error: NextResponse; session?: never }
  | { error?: never; session: AdminSession };

export async function requireAdmin(): Promise<AdminGuard> {
  const session = (await getServerSession(authOptions)) as AdminSession | null;

  if (!session?.tenantId) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (session.isStaff === true) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const result = await pool.query(
    `SELECT is_admin FROM tenants WHERE id = $1`,
    [session.tenantId]
  );
  const row = result.rows[0] as { is_admin: boolean } | undefined;

  if (!row?.is_admin) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { session };
}
