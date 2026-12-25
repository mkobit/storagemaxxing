import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

// An ancestor with `overflow: hidden` clips content without growing the
// document's scrollWidth, so measure each element against the viewport.
const overflowingTestIds = (testIds: readonly string[]): readonly string[] =>
  testIds.filter((testId) => {
    const element = document.querySelector(`[data-testid="${testId}"]`);
    return (
      element === null ||
      element.getBoundingClientRect().right > window.innerWidth
    );
  });

describe("desktop overflow", () => {
  it("BOM and Options content stays inside a 1280 px viewport", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await page.getByTestId("create-space-open").click();
        await page.getByTestId("create-space-name").fill("Overflow drawer");
        await page
          .getByTestId("create-space-system")
          .selectOption("gridfinity");
        await page.getByTestId("create-space-columns").fill("10");
        await page.getByTestId("create-space-rows").fill("10");
        await page.getByTestId("create-space-depth").fill("3");
        await page.getByTestId("create-space-submit").click();

        await page.getByTestId("add-bin-gridfinity-1x1x2").click();
        await expectLocator(
          page.getByTestId("layout-validity-badge"),
        ).toHaveText("valid");

        await page.getByRole("tab", { name: "BOM" }).click();
        await expectLocator(page.getByTestId("bom-total")).toBeVisible();
        expect(
          await page.evaluate(overflowingTestIds, [
            "bom-panel",
            "bom-download-csv",
            "bom-total",
          ]),
        ).toEqual([]);

        await page.getByRole("tab", { name: "Options" }).click();
        await expectLocator(
          page.getByTestId("strategy-card-opengrid"),
        ).toBeVisible();
        expect(
          await page.evaluate(overflowingTestIds, [
            "strategy-card-schaller",
            "strategy-card-gridfinity",
            "strategy-card-akromils",
            "strategy-card-opengrid",
          ]),
        ).toEqual([]);
      },
      { viewport: { width: 1280, height: 800 } },
    );
  });
});
