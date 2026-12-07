import { describe, expect, it } from "vitest";
import {
  isPreviewableWebsiteStatus,
  signWebsitePreview,
  verifyWebsitePreview,
  WEBSITE_PREVIEW_TTL_MS,
} from "@/lib/website-preview";

const secret = "test-secret";

describe("website preview token", () => {
  it("accepts a token for the same slug before it expires", () => {
    const now = 1_700_000_000_000;
    const token = signWebsitePreview("studio-test", secret, now);
    expect(
      verifyWebsitePreview(token, "studio-test", secret, now + 1000)
    ).toBe(true);
  });

  it("rejects another slug, a bad signature, and an expired token", () => {
    const now = 1_700_000_000_000;
    const token = signWebsitePreview("studio-test", secret, now);
    expect(verifyWebsitePreview(token, "other-salon", secret, now)).toBe(false);
    expect(verifyWebsitePreview(`${token}x`, "studio-test", secret, now)).toBe(
      false
    );
    expect(
      verifyWebsitePreview(
        token,
        "studio-test",
        secret,
        now + WEBSITE_PREVIEW_TTL_MS + 1
      )
    ).toBe(false);
    expect(verifyWebsitePreview("1", "studio-test", secret, now)).toBe(false);
  });

  it("only treats draft and pending sites as previewable", () => {
    expect(isPreviewableWebsiteStatus("draft")).toBe(true);
    expect(isPreviewableWebsiteStatus("pending_approval")).toBe(true);
    expect(isPreviewableWebsiteStatus("published")).toBe(false);
  });
});
