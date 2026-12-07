import { requireAdmin } from "@/lib/auth/require-admin";
import pool from "@/lib/db";
import { publicTenantSiteUrl } from "@/lib/owner-locale";
import {
  isPreviewableWebsiteStatus,
  signWebsitePreview,
} from "@/lib/website-preview";
import { NextRequest, NextResponse } from "next/server";

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Admin-only redirect onto a draft or pending tenant site.
 * The session is checked here (the admin host). The tenant host then
 * checks the signed `preview` token, because the login cookie is not
 * shared with `{slug}.localhost`.
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const slug = (req.nextUrl.searchParams.get("slug") ?? "").toLowerCase();
  if (!SLUG.test(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }

  const result = await pool.query(
    `SELECT website_status FROM tenants WHERE slug = $1`,
    [slug]
  );
  const status = result.rows[0]?.website_status as string | undefined;
  if (!isPreviewableWebsiteStatus(status)) {
    return NextResponse.json(
      { error: "Site is not a draft or pending preview" },
      { status: 400 }
    );
  }

  const secret = process.env.NEXTAUTH_SECRET ?? "";
  if (!secret) {
    return NextResponse.json({ error: "Preview unavailable" }, { status: 500 });
  }

  const token = signWebsitePreview(slug, secret);
  const url = `${publicTenantSiteUrl(slug)}/?preview=${encodeURIComponent(token)}`;
  return NextResponse.redirect(url);
}
