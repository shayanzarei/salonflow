import { test, expect } from "./fixtures";
import { loginAsStaff } from "./helpers/auth";
import { baseUrl } from "./helpers/env";

test.describe("9. Staff ACL", () => {
  test.use({ allowHttpStatuses: [401, 403, 405] });

  test("owner pages redirect; owner APIs return 401/403", async ({ page }) => {
    await loginAsStaff(page);

    for (const path of ["/dashboard", "/settings", "/staff"]) {
      await page.goto(`${baseUrl()}${path}`);
      await expect(page).toHaveURL(/\/staff-portal/);
    }

    const checks: { method: "GET" | "POST"; path: string }[] = [
      { method: "GET", path: "/api/settings" },
      { method: "POST", path: "/api/services" },
      { method: "POST", path: "/api/bookings/manual" },
      { method: "POST", path: "/api/staff" },
    ];

    for (const check of checks) {
      const res =
        check.method === "GET"
          ? await page.request.get(`${baseUrl()}${check.path}`)
          : await page.request.post(`${baseUrl()}${check.path}`, {
              multipart: { noop: "1" },
            });
      expect(
        [401, 403],
        `${check.method} ${check.path} returned ${res.status()}`
      ).toContain(res.status());
    }
  });
});
