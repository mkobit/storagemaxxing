import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("solver-worker", () => {
  it("runs OR-Tools CP-SAT WASM in a Web Worker when Optimize is clicked", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("empty-state-try-sample").click();
      await expectLocator(page.locator("canvas")).toBeVisible();

      const solveBtn = page.getByTestId("solve-layout-button");
      await expectLocator(solveBtn).toBeVisible();
      await expectLocator(solveBtn).toBeEnabled();
      await solveBtn.click();

      const status = page.getByTestId("solver-status");
      await expectLocator(status).toContainText(
        /Layout solved\.|Feasible layout found\./,
        { timeout: 15000 },
      );

      const usePreviewBtn = page.getByRole("button", { name: "Use preview" });
      await expectLocator(usePreviewBtn).toBeVisible();
      await usePreviewBtn.click();

      await expectLocator(usePreviewBtn).toBeHidden();
    });
  });
});
