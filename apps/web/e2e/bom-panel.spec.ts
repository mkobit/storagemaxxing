import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("bom-panel", () => {
  it("BOMPanel has the glass panel treatment in both themes", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByRole("button", { name: "BOM" }).click();

      const panel = page.getByTestId("bom-panel");
      await expectLocator(panel).toHaveCSS("backdrop-filter", /^(?!none$)/);

      await page.getByTestId("theme-toggle").click();
      await expectLocator(page.locator("html")).toHaveClass(/dark/);
      await expectLocator(panel).toHaveCSS("backdrop-filter", /^(?!none$)/);
    });
  });
});
