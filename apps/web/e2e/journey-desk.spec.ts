import { describe, it } from "bun:test";
import {
  addExactly,
  enterDrawer,
  expectBomQuantity,
  expectLayoutStatus,
  openView,
} from "./journey-steps";
import {
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

// The app has no blocked zones, grid tiles, or cable routes yet. This covers
// the desk size, openGrid holders, and their count in the BOM.
describe("journey 5: plan the underside of a desk", () => {
  it("enters the desk size, adds openGrid holders, and gets them in the BOM", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await enterDrawer(page, {
        name: "Desk underside",
        system: "opengrid",
        width: "48",
        depth: "24",
        height: "3",
      });

      await addExactly(page, "openGrid Hook Panel 1x1", 2);
      await expectLayoutStatus(page, "valid");

      await openView(page, "BOM");
      await expectBomQuantity(page, "OG-ACC-HOOK", 2);
    });
  });
});
