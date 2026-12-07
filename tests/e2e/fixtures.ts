import { test as base, expect } from "@playwright/test";
import { attachStrictNetworkGuards } from "./helpers/network";

type Fixtures = {
  /** Extra HTTP statuses the test expects (e.g. 409 conflict race). */
  allowHttpStatuses: number[];
};

export const test = base.extend<Fixtures>({
  allowHttpStatuses: [[], { option: true }],

  page: async ({ page, allowHttpStatuses }, use, testInfo) => {
    const guards = attachStrictNetworkGuards(page, testInfo, {
      allowStatus: allowHttpStatuses,
    });
    await use(page);
    guards.assertClean();
  },
});

export { expect };
