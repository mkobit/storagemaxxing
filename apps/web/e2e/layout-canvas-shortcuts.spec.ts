import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("layout-canvas-shortcuts", () => {
  it("opens shortcuts popover with '?', toggles 2D/3D with 2/3, resets viewport with R, and ignores text inputs", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("empty-state-try-sample").click();

      const canvas = page.locator("canvas");
      const toggle = page.getByTestId("wireframe-toggle");
      const popover = page.getByTestId("shortcuts-popover");

      await expectLocator(canvas).toBeVisible();
      await expectLocator(toggle).toHaveAttribute("aria-pressed", "false");
      await expectLocator(popover).toBeHidden();

      // '?' opens the native popover, Escape closes it
      await page.keyboard.press("?");
      await expectLocator(popover).toBeVisible();
      await page.keyboard.press("Escape");
      await expectLocator(popover).toBeHidden();

      // '3' and '2' switch between 3D wireframe and 2D modes
      await page.keyboard.press("3");
      await expectLocator(toggle).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("2");
      await expectLocator(toggle).toHaveAttribute("aria-pressed", "false");

      // 'R' resets viewport zoom without throwing or losing canvas
      await page.getByTestId("viewport-zoom-in").click();
      await page.keyboard.press("r");
      await expectLocator(canvas).toBeVisible();

      // Shortcuts are ignored when focus is inside a text input
      await page.getByTestId("create-space-open").click();
      const nameInput = page.getByTestId("create-space-name");
      await expectLocator(nameInput).toBeVisible();
      await nameInput.click();
      await page.keyboard.press("?");
      await page.keyboard.press("3");
      await expectLocator(popover).toBeHidden();
      await expectLocator(toggle).toHaveAttribute("aria-pressed", "false");
      const inputValue = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="create-space-name"]');
        return el instanceof HTMLInputElement ? el.value : "";
      });
      expect(inputValue).toBe("?3");
    });
  });
});
