/**
 * Explicit tenant column lists for auth/tenant resolution.
 *
 * Never include password_hash. Public selects exclude is_admin and
 * owner contact; they do include stripe_subscription_id solely for
 * server-side entitlement (canAccessPublicWebsite). Owner selects add
 * billing customer id + owner contact; still never password_hash.
 */

import type { ProfessionalContent } from "@/lib/professional-template";

/** Columns safe to return on public booking / public website paths. */
export const PUBLIC_TENANT_COLUMNS = [
  "id",
  "name",
  "slug",
  "plan_tier",
  "logo_url",
  "primary_color",
  "tagline",
  "about",
  "address",
  "hours",
  "iana_timezone",
  "phone",
  "hero_image_url",
  "about_image_url",
  "social_instagram",
  "social_facebook",
  "social_tiktok",
  "social_youtube",
  "business_started_at",
  "tenant_status",
  "website_status",
  "trial_started_at",
  "trial_ends_at",
  // Needed for canAccessPublicWebsite (published ∧ paid-or-trial).
  // Never rendered to customers; server-side entitlement only.
  "stripe_subscription_id",
  "website_review_submitted_at",
  "website_published_at",
  "website_review_note",
  "website_template",
  "seo_title",
  "meta_description",
  "tpl_hero_eyebrow",
  "tpl_hero_description",
  "tpl_services_title",
  "tpl_services_description",
  "tpl_cta_title",
  "tpl_cta_description",
  "tpl_footer_about",
  "professional_content",
  "created_at",
] as const;

/**
 * Columns for salon-owner dashboard/API work. Includes billing identifiers
 * and owner contact fields; still excludes password_hash and is_admin.
 */
export const OWNER_TENANT_COLUMNS = [
  ...PUBLIC_TENANT_COLUMNS,
  "owner_email",
  "owner_first_name",
  "owner_last_name",
  "owner_role",
  "stripe_customer_id",
  // stripe_subscription_id already on PUBLIC_TENANT_COLUMNS (entitlement).
  "email_verified_at",
  "trial_warning_3d_sent_at",
  "trial_expired_email_sent_at",
] as const;

export type PublicTenant = {
  id: string;
  name: string;
  slug: string;
  plan_tier: "solo" | "hub" | "agency";
  logo_url: string | null;
  primary_color: string | null;
  tagline: string | null;
  about: string | null;
  address: string | null;
  hours: string | null;
  iana_timezone: string;
  phone?: string | null;
  hero_image_url: string | null;
  about_image_url: string | null;
  social_instagram: string | null;
  social_facebook: string | null;
  social_tiktok: string | null;
  social_youtube: string | null;
  business_started_at: string | null;
  tenant_status: "trial" | "active" | "suspended" | "pending_verification";
  website_status: "draft" | "pending_approval" | "published";
  trial_started_at: string | null;
  trial_ends_at: string | null;
  stripe_subscription_id?: string | null;
  website_review_submitted_at: string | null;
  website_published_at: string | null;
  website_review_note: string | null;
  website_template:
    | "signuture"
    | "luxe"
    | "minimalist"
    | "urban"
    | "professional"
    | "playful";
  seo_title: string | null;
  meta_description: string | null;
  tpl_hero_eyebrow: string | null;
  tpl_hero_description: string | null;
  tpl_services_title: string | null;
  tpl_services_description: string | null;
  tpl_cta_title: string | null;
  tpl_cta_description: string | null;
  tpl_footer_about: string | null;
  professional_content: ProfessionalContent | null;
  created_at: string;
};

export type OwnerTenant = PublicTenant & {
  owner_email?: string | null;
  owner_first_name?: string | null;
  owner_last_name?: string | null;
  owner_role?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  email_verified_at?: string | null;
  trial_warning_3d_sent_at?: string | null;
  trial_expired_email_sent_at?: string | null;
};

export const PUBLIC_TENANT_SELECT = PUBLIC_TENANT_COLUMNS.join(", ");
export const OWNER_TENANT_SELECT = OWNER_TENANT_COLUMNS.join(", ");
