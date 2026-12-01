import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

describe("mobile-a11y", () => {
  it("mobile viewport has zero WCAG violations across empty and packed workspace tabs", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await expectLocator(page.getByTestId("toolbar")).toBeVisible();

        const emptyResults = await page.runAxe(WCAG_TAGS);
        expect(emptyResults.violations).toEqual([]);

        await page.getByTestId("empty-state-try-sample").click();
        await expectLocator(page.locator("canvas")).toBeVisible();

        for (const tab of ["Layout", "BOM", "Options"] as const) {
          await page.getByRole("button", { name: tab, exact: true }).click();
          const results = await page.runAxe(WCAG_TAGS);
          expect(results.violations).toEqual([]);
        }
      },
      { viewport: { width: 390, height: 844 } },
    );
  });
});
