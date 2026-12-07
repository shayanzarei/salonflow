import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  try {
    const formData = await req.formData();
    const id = formData.get('id') as string;

    await pool.query(
      `DELETE FROM staff WHERE id = $1 AND tenant_id = $2`,
      [id, guard.tenant.id]
    );

    return NextResponse.redirect(new URL('/staff', req.url));
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error('Unknown error');
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
