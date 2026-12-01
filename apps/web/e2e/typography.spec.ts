import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("typography", () => {
  it("headings use Outfit and body text uses Inter", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByRole("button", { name: "BOM" }).click();
      const heading = page.getByRole("heading", { name: "Bill of Materials" });
      await expectLocator(heading).toBeVisible();
      await expectLocator(heading).toHaveCSS("font-family", /Outfit/);

      const bodyText = page.getByTestId("mode-select");
      await expectLocator(bodyText).toHaveCSS("font-family", /Inter/);
    });
  });
});
