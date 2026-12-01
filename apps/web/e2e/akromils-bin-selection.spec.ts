import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("akromils-bin-selection", () => {
  it("Akro-Mils bin selection: a space named for a non-Gridfinity system packs an Akro-Mils SKU and updates validity", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Tool tray");
      await page.getByTestId("create-space-system").selectOption("akromils");
      await page.getByTestId("create-space-columns").fill("8");
      await page.getByTestId("create-space-rows").fill("6");
      await page.getByTestId("create-space-depth").fill("4");
      await page.getByTestId("create-space-submit").click();

      await page.getByTestId("add-bin-akromils-30010").click();
      const minInput = page
        .getByTestId("constraint-row-akromils-30010")
        .getByLabel("Min:");

      await expectLocator(
        page.getByTestId("constraint-row-akromils-30010"),
      ).toContainText("Akro-Mils 30010");

      await minInput.fill("2");
      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await minInput.fill("500");
      await expectLocator(
        page.getByTestId("layout-validity-badge"),
      ).not.toHaveText("valid");

      await minInput.fill("2");
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );
    });
  });

  it("create-space-system dropdown alone drives the Add Bins catalog filter, independent of the space name", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Kitchen drawer");
      await page.getByTestId("create-space-system").selectOption("schaller");
      await page.getByTestId("create-space-columns").fill("10");
      await page.getByTestId("create-space-rows").fill("10");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-submit").click();

      await expectLocator(
        page.getByTestId("add-bin-schaller-1x1x2"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("add-bin-gridfinity-1x1x2"),
      ).toHaveCount(0);
    });
  });
});
