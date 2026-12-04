import { getPublicTenant } from "@/lib/auth/get-public-tenant";
import { computeSlots } from "@/lib/availability";
import { canAccessPublicWebsite } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const serviceId = searchParams.get("serviceId");
  const staffId = searchParams.get("staffId");
  const date = searchParams.get("date"); // YYYY-MM-DD

  if (!serviceId || !staffId || !date) {
    return NextResponse.json(
      { error: "serviceId, staffId, and date are required" },
      { status: 400 }
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
  }

  const tenant = await getPublicTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }
  if (!canAccessPublicWebsite(tenant)) {
    return NextResponse.json(
      { error: "Booking website is not available" },
      { status: 403 }
    );
  }

  const slots = await computeSlots({
    serviceId,
    staffId,
    date,
    tenantId: tenant.id,
  });

  return NextResponse.json(
    { slots },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
