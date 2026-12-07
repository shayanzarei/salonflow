import type { Page, TestInfo } from "@playwright/test";

const EXPECTED_STATUS = new Set([
  // Allowlisted statuses that tests may provoke on purpose.
]);

/**
 * Fail the test on pageerrors and unexpected 4xx/5xx responses.
 * Ignores Next.js HMR / favicon / known hydration noise.
 */
export function attachStrictNetworkGuards(
  page: Page,
  testInfo: TestInfo,
  opts?: { allowStatus?: number[] }
) {
  const allow = new Set([...(opts?.allowStatus ?? []), ...EXPECTED_STATUS]);
  const failures: string[] = [];

  page.on("pageerror", (err) => {
    if (/Hydration failed/i.test(err.message)) return;
    failures.push(`pageerror: ${err.message}`);
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/Failed to load resource:.*404/i.test(text)) return;
    if (/Hydration failed/i.test(text)) return;
    if (/Download the React DevTools/i.test(text)) return;
    // Transient next-auth session fetch abort during client navigations.
    if (/CLIENT_FETCH_ERROR/i.test(text)) return;
    if (/Failed to fetch.*\/api\/auth\/session/i.test(text)) return;
    failures.push(`console: ${text}`);
  });

  page.on("response", (res) => {
    const status = res.status();
    if (status < 400) return;
    if (allow.has(status)) return;
    const url = res.url();
    // Next.js / tooling noise
    if (url.includes("/_next/") || url.includes("favicon")) return;
    // Soft-nav / RSC probes sometimes 404 on intentional notFound() pages
    if (status === 404 && allow.has(404)) return;
    failures.push(`http ${status} ${url}`);
  });

  testInfo.attachments; // keep reference
  return {
    assertClean: () => {
      if (failures.length) {
        throw new Error(
          `Browser errors / unexpected HTTP failures:\n- ${failures.join("\n- ")}`
        );
      }
    },
  };
}
