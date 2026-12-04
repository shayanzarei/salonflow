import { requireAdmin } from "@/lib/auth/require-admin";
import { parseUploadPurpose, storeValidatedImage } from "@/lib/uploads";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/admin/uploads — super-admin image upload (admin website editors).
 * Accepts the same multipart `file` + optional `purpose` as /api/uploads.
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  let file: File | null = null;
  let formPurpose: FormDataEntryValue | null = null;
  try {
    const form = await req.formData();
    const entry = form.get("file");
    if (!entry || typeof entry === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    file = entry as File;
    formPurpose = form.get("purpose");
  } catch (err) {
    console.error("[admin upload] formData parse error:", err);
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const rawPurpose =
    req.nextUrl.searchParams.get("purpose") ??
    (typeof formPurpose === "string" ? formPurpose : null);
  const purpose = rawPurpose ? parseUploadPurpose(rawPurpose) : "other";
  if (!purpose) {
    return NextResponse.json({ error: "Invalid upload purpose" }, { status: 400 });
  }

  return storeValidatedImage(file, `uploads/admin/${purpose}`);
}
