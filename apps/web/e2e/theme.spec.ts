import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("theme", () => {
  it("toggling the theme updates the .dark class and survives a reload", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      const html = page.locator("html");
      await expectLocator(html).not.toHaveClass(/dark/);

      await page.getByTestId("theme-toggle").click();
      await expectLocator(html).toHaveClass(/dark/);

      await page.reload();
      await expectLocator(html).toHaveClass(/dark/);
    });
  });

  it("a corrupted stored theme preference degrades to system default", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await expectLocator(page.locator("html")).not.toHaveClass(/dark/);
        await expectLocator(page.getByTestId("toolbar")).toBeVisible();
      },
      {
        initScripts: [
          'window.localStorage.setItem("storagemaxxing-theme", "not-a-real-theme");',
        ],
      },
    );
  });
});
