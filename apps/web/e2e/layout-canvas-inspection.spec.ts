import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("layout-canvas-inspection", () => {
  it("sizes canvas responsively to its container with devicePixelRatio and inspects bins in Select mode", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("empty-state-try-sample").click();

      const canvas = page.locator("canvas");
      await expectLocator(canvas).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      const canvasMetrics = await page.evaluate(() => {
        const el = document.querySelector("canvas");
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        return {
          clientWidth: el.clientWidth,
          clientHeight: el.clientHeight,
          backingWidth: el.width,
          backingHeight: el.height,
          expectedBackingWidth: Math.round(el.clientWidth * dpr),
          expectedBackingHeight: Math.round(el.clientHeight * dpr),
          left: rect.left,
          top: rect.top,
        };
      });
      expect(canvasMetrics).not.toBeNull();
      if (!canvasMetrics) return;
      expect(canvasMetrics.clientWidth).toBeGreaterThan(0);
      expect(canvasMetrics.clientHeight).toBeGreaterThan(0);
      expect(canvasMetrics.backingWidth).toBe(
        canvasMetrics.expectedBackingWidth,
      );
      expect(canvasMetrics.backingHeight).toBe(
        canvasMetrics.expectedBackingHeight,
      );

      // Find a placed bin on the canvas by probing points inside the centered layout area.
      const hitPoint = await page.evaluate(async () => {
        const el = document.querySelector("canvas");
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const squareSize = Math.max(40, Math.min(rect.width, rect.height) - 40);
        const startX = rect.left + (rect.width - squareSize) / 2;
        const startY = rect.top + (rect.height - squareSize) / 2;
        const fractions = [0.1, 0.2, 0.3, 0.4, 0.5];
        for (const fy of fractions) {
          for (const fx of fractions) {
            const x = startX + squareSize * fx;
            const y = startY + squareSize * fy;
            el.dispatchEvent(
              new MouseEvent("mousemove", {
                bubbles: true,
                clientX: x,
                clientY: y,
              }),
            );
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            if (document.querySelector('[data-testid="bin-inspector"]')) {
              return { x, y };
            }
          }
        }
        return null;
      });
      expect(hitPoint).not.toBeNull();
      if (!hitPoint) return;

      await expectLocator(page.getByTestId("bin-inspector")).toBeVisible();
      await expectLocator(page.getByTestId("bin-inspector-name")).toBeVisible();
      await expectLocator(page.getByTestId("bin-inspector-sku")).toBeVisible();
      await expectLocator(
        page.getByTestId("bin-inspector-footprint"),
      ).toContainText("in");
      await expectLocator(
        page.getByTestId("bin-inspector-count"),
      ).toBeVisible();

      // Leaving the canvas clears hover-only inspection.
      await page.evaluate(() => {
        const el = document.querySelector("canvas");
        el?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      });
      await expectLocator(page.getByTestId("bin-inspector")).toBeHidden();

      // Clicking the bin pins the inspector even after mouseleave.
      await page.evaluate(({ x, y }) => {
        const el = document.querySelector("canvas");
        el?.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            clientX: x,
            clientY: y,
          }),
        );
        el?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      }, hitPoint);
      await expectLocator(page.getByTestId("bin-inspector")).toBeVisible();

      await page.getByRole("button", { name: "Close bin details" }).click();
      await expectLocator(page.getByTestId("bin-inspector")).toBeHidden();
    });
  });
});
