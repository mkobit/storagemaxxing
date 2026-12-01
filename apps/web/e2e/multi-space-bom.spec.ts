import { describe, it } from "bun:test";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const createSpace = async (
  page: WebViewPage,
  options: { name: string; columns: number; rows: number; depth: number },
) => {
  await page.waitForSelector('[data-testid="toolbar"]');
  const openButton = page.getByTestId("create-space-open");
  if (await openButton.isVisible()) {
    await openButton.click();
  }
  await page.getByTestId("create-space-name").fill(options.name);
  await page.getByTestId("create-space-system").selectOption("gridfinity");
  await page.getByTestId("create-space-columns").fill(String(options.columns));
  await page.getByTestId("create-space-rows").fill(String(options.rows));
  await page.getByTestId("create-space-depth").fill(String(options.depth));
  await page.getByTestId("create-space-submit").click();
};

const addBinWithExactCount = async (
  page: WebViewPage,
  binId: string,
  count: number,
) => {
  await page.getByTestId(`add-bin-${binId}`).click();
  const row = page.getByTestId(`constraint-row-${binId}`);
  await row.getByLabel("Min:").fill(String(count));
  await row.getByLabel("Max:").fill(String(count));
};

const bomQuantityFor = (page: WebViewPage, sku: string) =>
  page
    .getByTestId("bom-panel")
    .locator("tr", { hasText: sku })
    .locator("td")
    .nth(2);

describe("multi-space-bom", () => {
  it("planning a whole tool chest aggregates bin quantities from every space into one BOM", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createSpace(page, {
        name: "Top drawer",
        columns: 10,
        rows: 6,
        depth: 2,
      });
      await addBinWithExactCount(page, "gridfinity-1x1x2", 6);
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await createSpace(page, {
        name: "Bottom drawer",
        columns: 8,
        rows: 8,
        depth: 2,
      });
      await addBinWithExactCount(page, "gridfinity-2x2x2", 4);
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await page.getByRole("button", { name: "BOM" }).click();

      const panel = page.getByTestId("bom-panel");
      await expectLocator(panel.locator("tbody tr")).toHaveCount(2);
      await expectLocator(bomQuantityFor(page, "GF-112")).toHaveText("6");
      await expectLocator(bomQuantityFor(page, "GF-222")).toHaveText("4");
    });
  });
});
