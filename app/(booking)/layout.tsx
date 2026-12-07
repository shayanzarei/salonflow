import { getServerTranslations } from "@/lib/i18n/server";
import { canAccessPublicWebsite, getTenant } from "@/lib/tenant";
import { isMainSiteHost } from "@/lib/main-site";
import { isAdminWebsitePreview } from "@/lib/website-preview";
import type { Metadata } from "next";
import { headers } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const hdr = await headers();
  const host = hdr.get("x-forwarded-host") ?? hdr.get("host");
  if (isMainSiteHost(host)) return {};

  const tenant = await getTenant();
  if (!tenant) return {};

  const preview = await isAdminWebsitePreview(tenant.website_status, tenant.slug);
  if (!preview) return {};

  return { robots: { index: false, follow: false } };
}

export default async function BookingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hdr = await headers();
  const host = hdr.get("x-forwarded-host") ?? hdr.get("host");
  if (isMainSiteHost(host)) return <>{children}</>;

  const tenant = await getTenant();
  if (!tenant) return <>{children}</>;

  const preview = await isAdminWebsitePreview(tenant.website_status, tenant.slug);

  if (!canAccessPublicWebsite(tenant) && !preview) {
    const { t } = await getServerTranslations();
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center px-4 text-center">
        <h1 className="text-3xl font-bold text-gray-900">{t.website.comingSoonTitle}</h1>
        <p className="mt-3 max-w-xl text-sm text-gray-600 sm:text-base">
          {t.website.comingSoonBody}
        </p>
      </main>
    );
  }

  if (!preview) return <>{children}</>;

  const { t } = await getServerTranslations();
  return (
    <>
      <div
        role="status"
        className="sticky top-0 z-50 bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-amber-950"
      >
        {t.website.previewBar}
      </div>
      {children}
    </>
  );
}
