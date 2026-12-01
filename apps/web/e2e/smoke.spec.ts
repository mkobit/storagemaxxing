import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("smoke", () => {
  it("has toolbar and shows home page", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      const toolbar = page.getByTestId("toolbar");
      await expectLocator(toolbar).toBeVisible();

      const selectBtn = page.getByTestId("mode-select");
      await expectLocator(selectBtn).toBeVisible();
      await expectLocator(selectBtn).toHaveText("Select");
    });
  });
});
