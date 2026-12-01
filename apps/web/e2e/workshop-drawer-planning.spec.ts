import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("workshop-drawer-planning", () => {
  it("Workshop drawer planning: real dimensions, a chosen system, and hard-min bin counts tell the planner whether everything they wanted fits", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Workshop drawer");
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("14");
      await page.getByTestId("create-space-rows").fill("10");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();

      await page.getByTestId("add-bin-gridfinity-2x2x2").click();
      await page.getByTestId("add-bin-gridfinity-1x1x2").click();

      await page
        .getByTestId("constraint-row-gridfinity-2x2x2")
        .getByLabel("Min:")
        .fill("2");
      await page
        .getByTestId("constraint-row-gridfinity-1x1x2")
        .getByLabel("Min:")
        .fill("3");

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );
    });
  });
});
