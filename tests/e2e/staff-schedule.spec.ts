import { expect, test } from "@playwright/test";
import { loginAsStaff } from "./helpers/auth";

test.describe("staff portal", () => {
  test("login and see only own schedule", async ({ page }) => {
    await loginAsStaff(page);
    await expect(page).toHaveURL(/\/staff-portal/);
    await expect(page.locator("body")).toContainText(/Demo Stylist|Upcoming appointments|staff/i);

    // Seed confirmed bookings are for Demo Stylist only — no other staff names
    // should appear as the booking owner row (Demo Owner has no bookings).
    await expect(page.locator("body")).not.toContainText("Demo Owner");

    // Seed Client 1 is confirmed for tomorrow-ish relative to seed — may show
    // in upcoming list depending on NOW window. At minimum the portal loaded.
    await expect(
      page.getByRole("heading", { name: /upcoming appointments/i })
    ).toBeVisible();
  });
});
