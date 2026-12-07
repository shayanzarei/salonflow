import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;
  const tenant = guard.tenant;

  const { rows } = await pool.query(
    `SELECT * FROM service_categories WHERE tenant_id = $1 ORDER BY sort_order, name`,
    [tenant.id]
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;
  const tenant = guard.tenant;

  const body = await req.json();
  const name = (body.name as string)?.trim();
  const description = (body.description as string)?.trim() || null;

  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });

  const { rows } = await pool.query(
    `INSERT INTO service_categories (tenant_id, name, description)
     VALUES ($1, $2, $3)
     ON CONFLICT (tenant_id, name) DO NOTHING
     RETURNING *`,
    [tenant.id, name, description]
  );

  if (!rows[0]) return NextResponse.json({ error: "Category already exists" }, { status: 409 });
  return NextResponse.json(rows[0], { status: 201 });
}
