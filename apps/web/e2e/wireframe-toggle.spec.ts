import { describe, it } from "bun:test";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const openDevTools = async (page: WebViewPage) => {
  await page.getByTestId("dev-tools-menu").locator("summary").click();
};

const closeDevTools = async (page: WebViewPage) => {
  await page.getByTestId("dev-tools-menu").locator("summary").click();
};

describe("wireframe-toggle", () => {
  it("wireframe toggle flips rendering mode without disturbing validity", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-starter-bins").click();
      await closeDevTools(page);

      const canvas = page.locator("canvas");
      const badge = page.getByTestId("layout-validity-badge");
      const toggle = page.getByTestId("wireframe-toggle");

      await expectLocator(canvas).toBeVisible();
      await expectLocator(badge).toHaveText("valid");
      await expectLocator(toggle).toBeVisible();
      await expectLocator(toggle).toHaveAttribute("aria-pressed", "false");

      await toggle.click();

      await expectLocator(toggle).toHaveAttribute("aria-pressed", "true");
      await expectLocator(canvas).toBeVisible();
      await expectLocator(badge).toHaveText("valid");

      await toggle.click();

      await expectLocator(toggle).toHaveAttribute("aria-pressed", "false");
      await expectLocator(canvas).toBeVisible();
      await expectLocator(badge).toHaveText("valid");
    });
  });
});
