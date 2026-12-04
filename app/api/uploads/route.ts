import { authOptions } from "@/lib/auth-options";
import { parseUploadPurpose, storeValidatedImage } from "@/lib/uploads";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type UploadSession = Session & {
  isStaff?: boolean;
  isAdmin?: boolean;
  tenantId?: string;
  staffId?: string | null;
};

/**
 * POST /api/uploads — owner + staff image upload.
 *
 * Tenant and staff identity come only from the session. `purpose` (query
 * string or form field) selects what the image is for:
 *   - owner: profile | gallery | branding | logo | service | other
 *   - staff: profile only, and only for their own staffId
 * Platform admins use /api/admin/uploads instead.
 */
export async function POST(req: NextRequest) {
  const session = (await getServerSession(authOptions)) as UploadSession | null;
  if (!session?.tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.isAdmin === true) {
    return NextResponse.json(
      { error: "Forbidden: use /api/admin/uploads" },
      { status: 403 }
    );
  }

  let file: File | null = null;
  let formPurpose: FormDataEntryValue | null = null;
  let formStaffId: FormDataEntryValue | null = null;
  try {
    const form = await req.formData();
    const entry = form.get("file");
    if (!entry || typeof entry === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    file = entry as File;
    formPurpose = form.get("purpose");
    formStaffId = form.get("staff_id");
  } catch (err) {
    console.error("[upload] formData parse error:", err);
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const rawPurpose =
    req.nextUrl.searchParams.get("purpose") ??
    (typeof formPurpose === "string" ? formPurpose : null);
  const purpose = rawPurpose ? parseUploadPurpose(rawPurpose) : "other";
  if (!purpose) {
    return NextResponse.json({ error: "Invalid upload purpose" }, { status: 400 });
  }

  let pathPrefix: string;
  if (session.isStaff === true) {
    if (!session.staffId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (purpose !== "profile") {
      return NextResponse.json(
        { error: "Forbidden: staff may only upload a profile photo" },
        { status: 403 }
      );
    }
    if (
      typeof formStaffId === "string" &&
      formStaffId.trim() &&
      formStaffId.trim() !== session.staffId
    ) {
      return NextResponse.json(
        { error: "Forbidden: you can only upload your own profile photo" },
        { status: 403 }
      );
    }
    pathPrefix = `uploads/${session.tenantId}/staff/${session.staffId}`;
  } else {
    pathPrefix = `uploads/${session.tenantId}/${purpose}`;
  }

  return storeValidatedImage(file, pathPrefix);
}
