import { describe, expect, it } from "vitest";
import {
  buildLocalBusinessJsonLd,
  serializeJsonLd,
} from "@/lib/seo/json-ld";
import { isSafeHttpUrl } from "@/lib/url-safety";
import type { Tenant } from "@/types/tenant";

function minimalTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: "t1",
    name: "Salon",
    slug: "salon",
    plan_tier: "solo",
    tagline: null,
    about: null,
    address: null,
    hours: null,
    phone: null,
    primary_color: null,
    logo_url: null,
    hero_image_url: null,
    about_image_url: null,
    social_instagram: null,
    social_facebook: null,
    social_tiktok: null,
    social_youtube: null,
    iana_timezone: "Europe/Amsterdam",
    business_started_at: null,
    tenant_status: "active",
    website_status: "published",
    trial_started_at: null,
    trial_ends_at: null,
    website_review_submitted_at: null,
    website_published_at: null,
    website_review_note: null,
    website_template: "signature",
    seo_title: null,
    meta_description: null,
    tpl_hero_eyebrow: null,
    tpl_hero_description: null,
    tpl_services_title: null,
    tpl_services_description: null,
    tpl_cta_title: null,
    tpl_cta_description: null,
    tpl_footer_about: null,
    ...overrides,
  } as Tenant;
}

describe("serializeJsonLd", () => {
  it("escapes < as \\u003c so script breakout is impossible", () => {
    const blob = buildLocalBusinessJsonLd({
      tenant: minimalTenant({
        name: '</script><script>alert(1)</script>',
        about: 'Nice place <img src=x onerror=alert(1)>',
      }),
      pageUrl: "https://salon.solohub.nl/",
      services: [],
      reviewStats: null,
      workingHours: [],
    });
    const html = serializeJsonLd(blob);
    expect(html).not.toContain("<");
    expect(html).toContain("\\u003c/script>");
    expect(html).toContain("\\u003cscript>");
    // Round-trip still parses as the original strings
    const parsed = JSON.parse(html) as { name: string; description: string };
    expect(parsed.name).toContain("</script>");
    expect(parsed.description).toContain("<img");
  });
});

describe("isSafeHttpUrl", () => {
  it("allows empty and http(s)", () => {
    expect(isSafeHttpUrl("")).toBe(true);
    expect(isSafeHttpUrl("https://cdn.example/hero.jpg")).toBe(true);
    expect(isSafeHttpUrl("http://example.com/x")).toBe(true);
  });

  it("rejects javascript and data schemes", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });
});
