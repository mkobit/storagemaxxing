import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("constraint-editor-panel", () => {
  it("ConstraintEditorPanel has the glass panel treatment in both themes", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      const panel = page.getByTestId("constraint-editor-panel");
      await expectLocator(panel).toHaveCSS("backdrop-filter", /^(?!none$)/);

      await page.getByTestId("theme-toggle").click();
      await expectLocator(page.locator("html")).toHaveClass(/dark/);
      await expectLocator(panel).toHaveCSS("backdrop-filter", /^(?!none$)/);
    });
  });

  it("constraint row bin names stay visible with 2+ rows in the real 320px panel", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Schaller width check");
      await page.getByTestId("create-space-system").selectOption("schaller");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("24");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-submit").click();

      await page.getByTestId("add-bin-schaller-1x1x2").click();
      await page.getByTestId("add-bin-schaller-1x1x3").click();

      const firstName = page
        .getByTestId("constraint-row-schaller-1x1x2")
        .locator("span")
        .first();
      const secondName = page
        .getByTestId("constraint-row-schaller-1x1x3")
        .locator("span")
        .first();

      await expectLocator(firstName).toHaveText("Schaller 1x2 - 1 inch depth");
      await expectLocator(secondName).toHaveText("Schaller 1x3 - 1 inch depth");

      const firstBox = await firstName.boundingBox();
      const secondBox = await secondName.boundingBox();

      expect(firstBox?.width).toBeGreaterThan(0);
      expect(secondBox?.width).toBeGreaterThan(0);
    });
  });

  it("adds a Gridfinity accessory through its distinct accessible action", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Accessory space");
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("6");
      await page.getByTestId("create-space-rows").fill("6");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();

      const addAccessory = page.getByRole("button", {
        name: "Add Gridfinity Hook Plate 1x1",
      });
      await expectLocator(addAccessory).toBeVisible();
      await addAccessory.click();

      await expectLocator(
        page.getByTestId("constraint-row-gridfinity-hook-1x1"),
      ).toContainText("Gridfinity Hook Plate 1x1");
      await expectLocator(
        page.getByTestId("add-accessory-gridfinity-hook-1x1"),
      ).toHaveAccessibleName("Gridfinity Hook Plate 1x1 added");
    });
  });
});
