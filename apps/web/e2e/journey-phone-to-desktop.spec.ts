import { describe, it } from "bun:test";
import {
  addExactly,
  chosenBin,
  copyShareLink,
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

const PHONE = { viewport: { width: 390, height: 844 } };

describe("journey 3: measure on the phone and design on the desktop", () => {
  it("measures on the phone, adjusts on the desktop, and reads the BOM on the phone", async () => {
    const baseUrl = await getDefaultBaseUrl();

    let fromPhone = "";
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await enterDrawer(page, {
          name: "Hall drawer",
          width: "16",
          depth: "12",
          height: "4",
        });
        await systemCard(page, "Gridfinity")
          .getByRole("button", { name: "Select & Customize" })
          .click();
        await expectLayoutStatus(page, "valid");
        fromPhone = await copyShareLink(page);
      },
      PHONE,
    );

    let fromDesktop = "";
    await withWebViewPage(fromPhone, async (page) => {
      await expectLocator(
        page.getByRole("button", { name: /^Hall drawer/ }),
      ).toBeVisible();
      const removeAll = page.getByRole("button", {
        name: /^Remove constraint for /,
      });
      await expectLocator(removeAll.first()).toBeVisible();
      for (let left = await removeAll.count(); left > 0; left -= 1) {
        await removeAll.first().click();
        await expectLocator(removeAll).toHaveCount(left - 1);
      }
      await addExactly(page, "Gridfinity 2x2x2", 4);
      await expectLayoutStatus(page, "valid");
      fromDesktop = await copyShareLink(page);
    });

    await withWebViewPage(
      fromDesktop,
      async (page) => {
        await expectLayoutStatus(page, "valid");
        await openView(page, "Constraints");
        await expectLocator(
          chosenBin(page, "Gridfinity 2x2x2").getByLabel("Min:"),
        ).toHaveValue("4");
        await openView(page, "BOM");
        await expectBomQuantity(page, "GF-222", 4);
      },
      PHONE,
    );
  });
});
