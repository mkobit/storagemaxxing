import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("mobile-responsive", () => {
  it("at 390x844 viewport, zero horizontal overflow occurs and users can switch between Canvas, Constraints, and BOM", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await expectLocator(page.getByTestId("toolbar")).toBeVisible();
        await page.getByTestId("empty-state-try-sample").click();

        const canvas = page.locator("canvas");
        await expectLocator(canvas).toBeVisible();

        const assertNoHorizontalOverflow = async () => {
          const metrics = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
        };

        await assertNoHorizontalOverflow();

        const canvasBox = await canvas.boundingBox();
        expect(canvasBox?.width).toBeGreaterThan(300);

        const constraintPanel = page.getByTestId("constraint-editor-panel");
        expect((await constraintPanel.snapshot()).visible).toBe(false);

        await page
          .getByRole("tab", { name: "Constraints", exact: true })
          .click();
        await expectLocator(constraintPanel).toBeVisible();
        expect((await canvas.snapshot()).visible).toBe(false);
        const constraintBox = await constraintPanel.boundingBox();
        expect(constraintBox?.width).toBeGreaterThan(350);
        await assertNoHorizontalOverflow();

        await page.getByRole("tab", { name: "BOM", exact: true }).click();
        const bomPanel = page.getByTestId("bom-panel");
        await expectLocator(bomPanel).toBeVisible();
        await assertNoHorizontalOverflow();

        await page.getByRole("tab", { name: "Layout", exact: true }).click();
        await page.getByRole("tab", { name: "Canvas", exact: true }).click();
        await expectLocator(canvas).toBeVisible();
        await assertNoHorizontalOverflow();
      },
      { viewport: { width: 390, height: 844 } },
    );
  });

  it("at desktop 1280x800 viewport, ConstraintEditorPanel and Canvas remain side-by-side", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(
      baseUrl,
      async (page) => {
        await page.getByTestId("empty-state-try-sample").click();

        const constraintPanel = page.getByTestId("constraint-editor-panel");
        const canvas = page.locator("canvas");
        await expectLocator(constraintPanel).toBeVisible();
        await expectLocator(canvas).toBeVisible();

        expect(
          (await page.getByTestId("mobile-layout-tabs").snapshot()).visible,
        ).toBe(false);
      },
      { viewport: { width: 1280, height: 800 } },
    );
  });
});
