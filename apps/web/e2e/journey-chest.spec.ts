import { describe, it } from "bun:test";
import {
  addExactly,
  expectBomQuantity,
  expectLayoutStatus,
  openView,
} from "./journey-steps";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("journey 2: plan a chest as one group", () => {
  it("plans three drawers of the same size together and totals the BOM for the chest", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByRole("button", { name: "+ New space" }).click();
      const dialog = page.getByRole("dialog", { name: "Create space" });
      await dialog.getByText("IKEA STORKLINTA", { exact: true }).click();
      await dialog.getByLabel("Storage system").selectOption("gridfinity");
      await dialog.getByRole("button", { name: "Create space" }).click();

      await page.getByRole("button", { name: "Increase drawer count" }).click();
      await page.getByRole("button", { name: "Increase drawer count" }).click();
      await expectLocator(
        page.getByRole("spinbutton", { name: "Drawer count" }),
      ).toHaveValue("3");

      // One rule for all three drawers: six small bins in each.
      await addExactly(page, "Gridfinity 1x1x2", 6);
      await expectLayoutStatus(page, "valid");

      await openView(page, "BOM");
      await expectBomQuantity(page, "GF-112", 18);
    });
  });
});
