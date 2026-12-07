import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import { clampBufferMins } from "@/lib/conflict-check";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;
  const tenant = guard.tenant;

  try {

    const formData = await req.formData();
    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const description = formData.get("description") as string;
    const price = formData.get("price") as string;
    const duration_mins = formData.get("duration_mins") as string;
    const buffer_after_mins = clampBufferMins(Number(formData.get("buffer_after_mins") ?? 0));
    const categoryId = (formData.get("category_id") as string)?.trim() || null;
    const imageUrl = (formData.get("image_url") as string)?.trim() ?? "";
    const is_active = formData.get("is_active") === "true";

    await pool.query(
      `UPDATE services SET
         name = $1,
         description = NULLIF($2, ''),
         price = $3,
         duration_mins = $4,
         buffer_after_mins = $5,
         category_id = $6,
         category = CASE WHEN $6::uuid IS NOT NULL THEN NULL ELSE category END,
         image_url = NULLIF($7, ''),
         is_active = $8,
         is_draft = false
       WHERE id = $9 AND tenant_id = $10`,
      [
        name,
        description,
        parseFloat(price),
        parseInt(duration_mins, 10),
        buffer_after_mins,
        categoryId,
        imageUrl,
        is_active,
        id,
        tenant.id,
      ]
    );

    return NextResponse.redirect(new URL(`/services/${id}`, req.url));
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error("Unknown error");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
