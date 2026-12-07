import { test as base, expect } from "@playwright/test";
import { attachStrictNetworkGuards } from "./helpers/network";

type Fixtures = {
  /** Extra HTTP statuses the test expects (e.g. 409 conflict race). */
  allowHttpStatuses: number[];
};

export const test = base.extend<Fixtures>({
  allowHttpStatuses: [[], { option: true }],

  // Second arg is Playwright's fixture runner (commonly named `use`); rename
  // so eslint react-hooks does not treat it as the React `use` hook.
  page: async ({ page, allowHttpStatuses }, providePage) => {
    const guards = attachStrictNetworkGuards(page, {
      allowStatus: allowHttpStatuses,
    });
    await providePage(page);
    guards.assertClean();
  },
});

export { expect };
