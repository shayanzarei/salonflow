import MainSiteTermsPage from "@/components/marketing/MainSiteTermsPage";
import { isMainSiteHost } from "@/lib/main-site";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Terms of Service — SoloHub",
  description: "SoloHub terms of service (draft).",
};

export default async function TermsPage() {
  const hdr = await headers();
  const host = hdr.get("x-forwarded-host") ?? hdr.get("host");
  if (!isMainSiteHost(host)) {
    redirect("/");
  }
  return <MainSiteTermsPage />;
}
