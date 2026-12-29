import { describe, expect, it } from "bun:test";
import {
  addExactly,
  chosenBin,
  enterDrawer,
  expectBomQuantity,
  expectLayoutStatus,
  openView,
  systemCard,
} from "./journey-steps";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("journey 1: plan one drawer", () => {
  it("compares systems, selects one, changes bins, sees why something does not fit, and gets the BOM", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await enterDrawer(page, {
        name: "Workshop drawer",
        width: "24",
        depth: "15 3/4",
        height: "6",
      });

      for (const system of [
        "Gridfinity",
        "Akro-Mils",
        "Schaller",
        "OpenGrid",
      ] as const) {
        await expectLocator(systemCard(page, system)).toContainText(/Fill\d+%/);
      }

      await systemCard(page, "Gridfinity")
        .getByRole("button", { name: "Select & Customize" })
        .click();
      await expectLayoutStatus(page, "valid");
      await expectLocator(
        page.getByLabel(/^2D layout canvas, 24.* by 15/),
      ).toBeVisible();

      // Swap the suggested bins for the bins that the user wants.
      const removeAll = page.getByRole("button", {
        name: /^Remove constraint for /,
      });
      for (let left = await removeAll.count(); left > 0; left -= 1) {
        await removeAll.first().click();
        await expectLocator(removeAll).toHaveCount(left - 1);
      }
      await addExactly(page, "Gridfinity 2x2x2", 200);
      await expectLocator(
        page.getByText(/Gridfinity 2x2x2: .*200, placed \d+ \(\w+ minimum\)/),
      ).toBeVisible();

      const row = chosenBin(page, "Gridfinity 2x2x2");
      await row.getByLabel("Min:").fill("4");
      await row.getByLabel("Max:").fill("4");
      await expectLayoutStatus(page, "valid");

      await openView(page, "BOM");
      await expectBomQuantity(page, "GF-222", 4);
      const download = await page.waitForDownload(async () => {
        await page.getByRole("button", { name: "Download CSV" }).click();
      });
      expect(await Bun.file(await download.path()).text()).toContain("GF-222");
    });
  });
});
