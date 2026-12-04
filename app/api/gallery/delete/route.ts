import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { hasPackageFeature } from "@/lib/packages";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;
  const tenant = guard.tenant;
  const galleryEnabled = await hasPackageFeature(tenant, "gallery");
  if (!galleryEnabled) {
    return NextResponse.json(
      { error: "Gallery is not included in your current subscription." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const id = body.id as string;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await pool.query(
    `DELETE FROM gallery_items WHERE id = $1 AND tenant_id = $2`,
    [id, tenant.id]
  );

  return NextResponse.json({ ok: true });
}
