import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  getDrillFixtureBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("installation-constraints", () => {
  it("drillable toggle defaults to on and leaves real bins unaffected", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Drill toggle check");
      await page.getByTestId("create-space-system").selectOption("schaller");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("24");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-submit").click();

      const toggle = page.getByTestId("drillable-toggle");
      await expectLocator(toggle).toBeChecked();

      const addButton = page.getByTestId("add-bin-schaller-1x1x2");
      await expectLocator(addButton).toBeEnabled();

      await toggle.click();
      await expectLocator(toggle).not.toBeChecked();
      await expectLocator(addButton).toBeEnabled();

      await addButton.click();
      await expectLocator(
        page.getByTestId("constraint-row-schaller-1x1x2"),
      ).toBeVisible();

      await toggle.click();
      await expectLocator(toggle).toBeChecked();
      await expectLocator(addButton).toBeDisabled();
      await expectLocator(
        page.getByTestId("constraint-row-schaller-1x1x2"),
      ).toBeVisible();
    });
  });

  it("drill-mount bin is disabled in Add Bins once noDrill is set", async () => {
    const baseUrl = await getDrillFixtureBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Drill exclusion check");
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("8");
      await page.getByTestId("create-space-rows").fill("8");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();

      const toggle = page.getByTestId("drillable-toggle");
      await expectLocator(toggle).toBeChecked();

      const addButton = page.getByTestId("add-bin-test-drill-bin");
      await expectLocator(addButton).toBeEnabled();

      await toggle.click();
      await expectLocator(toggle).not.toBeChecked();
      await expectLocator(addButton).toBeDisabled();
    });
  });

  it("drill-mount bin already added is dropped from packed layout once noDrill is set", async () => {
    const baseUrl = await getDrillFixtureBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page
        .getByTestId("create-space-name")
        .fill("Drill exclusion packing check");
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("8");
      await page.getByTestId("create-space-rows").fill("8");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();

      await expectLocator(page.getByTestId("drillable-toggle")).toBeChecked();

      await page.getByTestId("add-bin-test-drill-bin").click();
      await expectLocator(
        page.getByTestId("constraint-row-test-drill-bin"),
      ).toBeVisible();

      await page.getByRole("tab", { name: "BOM" }).click();
      const bomPanel = page.getByTestId("bom-panel");
      await expectLocator(
        bomPanel.locator("tr", { hasText: "TEST-DRILL-1" }),
      ).toBeVisible();

      await page.getByRole("tab", { name: "Layout" }).click();
      await page.getByTestId("drillable-toggle").click();
      await page.getByRole("tab", { name: "BOM" }).click();
      await expectLocator(
        bomPanel.locator("tr", { hasText: "TEST-DRILL-1" }),
      ).toHaveCount(0);
    });
  });
});
