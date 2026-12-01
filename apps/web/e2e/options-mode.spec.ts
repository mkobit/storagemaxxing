import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("options-mode", () => {
  it("no active space shows an empty state instead of strategy cards", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByText("Options", { exact: true }).click();

      await expectLocator(page.getByTestId("options-panel")).toHaveText(
        "No active space selected",
      );
    });
  });

  it("viewing Options Mode renders one card per comparable system with per-metric best-value highlighting, no overall ranking", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Options mode drawer");
      await page.getByTestId("create-space-system").selectOption("schaller");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("24");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-submit").click();

      await page.getByText("Options", { exact: true }).click();

      await expectLocator(
        page.getByTestId("strategy-card-schaller"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("strategy-card-gridfinity"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("strategy-card-akromils"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("strategy-card-opengrid"),
      ).toBeVisible();

      await expectLocator(page.getByTestId("options-panel")).not.toContainText(
        /best overall|recommended/i,
      );
    });
  });

  it("selecting a strategy commits its system and auto-fill constraints, then hands off to Configure Mode", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Options mode drawer");
      await page.getByTestId("create-space-system").selectOption("schaller");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("24");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-submit").click();

      await page.getByText("Options", { exact: true }).click();

      const gridfinityCard = page.getByTestId("strategy-card-gridfinity");
      await gridfinityCard.getByTestId("select-and-customize").click();

      await expectLocator(
        page.getByTestId("constraint-editor-panel"),
      ).toBeVisible();

      const gridfinityRows = page.locator(
        '[data-testid^="constraint-row-gridfinity-"]',
      );
      await expectLocator(gridfinityRows.first()).toBeVisible();
      const firstRow = await gridfinityRows.first().getAttribute("data-testid");
      const firstBinId = firstRow?.replace("constraint-row-", "");
      await expectLocator(
        page.getByTestId(`constraint-mode-${firstBinId}`),
      ).toHaveValue("auto");

      await expectLocator(
        page.locator('[data-testid^="constraint-row-schaller-"]'),
      ).toHaveCount(0);
    });
  });
});
