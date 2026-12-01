import { describe, it } from "bun:test";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const setUpWorkshopDrawer = async (page: WebViewPage): Promise<void> => {
  await page.getByTestId("create-space-open").click();
  await page.getByTestId("create-space-name").fill("Workshop drawer");
  await page.getByTestId("create-space-system").selectOption("gridfinity");
  await page.getByTestId("create-space-columns").fill("14");
  await page.getByTestId("create-space-rows").fill("10");
  await page.getByTestId("create-space-depth").fill("2");
  await page.getByTestId("create-space-submit").click();
};

describe("constraint-edit-refresh", () => {
  it("changing a bin's count refreshes an already-packed layout without redoing setup", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await setUpWorkshopDrawer(page);

      await page.getByTestId("add-bin-gridfinity-2x2x2").click();
      const minInput = page
        .getByTestId("constraint-row-gridfinity-2x2x2")
        .getByLabel("Min:");
      await minInput.fill("2");

      const badge = page.getByTestId("layout-validity-badge");
      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(badge).toHaveText("valid");

      await minInput.fill("200");
      await expectLocator(badge).not.toHaveText("valid");

      await minInput.fill("2");
      await expectLocator(badge).toHaveText("valid");
    });
  });

  it("swapping the bin choice refreshes an already-packed layout without redoing setup", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await setUpWorkshopDrawer(page);

      await page.getByTestId("add-bin-gridfinity-2x2x2").click();
      await page
        .getByTestId("constraint-row-gridfinity-2x2x2")
        .getByLabel("Min:")
        .fill("200");

      const badge = page.getByTestId("layout-validity-badge");
      await expectLocator(badge).not.toHaveText("valid");

      await page
        .getByTestId("constraint-row-gridfinity-2x2x2")
        .getByTitle("Remove constraint")
        .click();
      await expectLocator(
        page.getByTestId("constraint-row-gridfinity-2x2x2"),
      ).toHaveCount(0);

      await page.getByTestId("add-bin-gridfinity-1x1x2").click();

      await expectLocator(
        page.getByTestId("constraint-row-gridfinity-1x1x2"),
      ).toBeVisible();
      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(badge).toHaveText("valid");
    });
  });
});
