import { describe, expect, it } from "bun:test";
import { binsOnCard, enterDrawer, openView, systemCard } from "./journey-steps";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

// The app cannot import a pack yet. This covers the question with the built-in
// catalog of a purchased system.
describe("journey 6: try containers before you buy them", () => {
  it("shows how many purchased bins fit a drawer and lists the same bins in the BOM", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await enterDrawer(page, {
        name: "Supply drawer",
        width: "24",
        depth: "15 3/4",
        height: "6",
      });
      const fitting = await binsOnCard(page, "Akro-Mils");
      expect(fitting).toBeGreaterThan(0);
      expect(await binsOnCard(page, "Gridfinity")).toBeGreaterThan(0);

      await systemCard(page, "Akro-Mils")
        .getByRole("button", { name: "Select & Customize" })
        .click();
      await openView(page, "BOM");

      const rows = page.getByRole("row", { name: /Akro-Mils/ });
      await expectLocator(rows.first()).toBeVisible();
      let listed = 0;
      for (let index = 0; index < (await rows.count()); index += 1) {
        const quantity = rows.nth(index).getByRole("cell").nth(2);
        listed += Number(await quantity.textContent());
      }
      expect(listed).toBe(fitting);
    });
  });
});
