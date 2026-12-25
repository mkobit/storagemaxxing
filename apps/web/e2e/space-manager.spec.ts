import { describe, expect, it } from "bun:test";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  pollPass,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const GRID_STROKE_COLOR = "#666666";

const createSpace = async (
  page: WebViewPage,
  options: {
    name: string;
    columns: number | string;
    rows: number | string;
    depth: number | string;
    backClearance?: string;
  },
) => {
  await page.waitForSelector('[data-testid="toolbar"]');
  const openButton = page.getByTestId("create-space-open");
  if (await openButton.isVisible()) {
    await openButton.click();
  }
  await page.getByTestId("create-space-name").fill(options.name);
  await page.getByTestId("create-space-columns").fill(String(options.columns));
  await page.getByTestId("create-space-rows").fill(String(options.rows));
  await page.getByTestId("create-space-depth").fill(String(options.depth));
  if (options.backClearance !== undefined) {
    await page
      .getByTestId("create-space-back-clearance")
      .fill(options.backClearance);
  }
  await page.getByTestId("create-space-system").selectOption("gridfinity");
  await page.getByTestId("create-space-submit").click();
};

const canvasStrokeBoundsPx = (page: WebViewPage) =>
  page.evaluate((color) => {
    const canvas = document.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return null;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const toHex = (v: number) => v.toString(16).padStart(2, "0");
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < data.length; i += 4) {
      const hex = `#${toHex(data[i])}${toHex(data[i + 1])}${toHex(data[i + 2])}`;
      if (hex !== color) continue;
      const px = (i / 4) % canvas.width;
      const py = Math.floor(i / 4 / canvas.width);
      minX = Math.min(minX, px);
      minY = Math.min(minY, py);
      maxX = Math.max(maxX, px);
      maxY = Math.max(maxY, py);
    }
    if (maxX < 0) return null;
    return { width: maxX - minX, height: maxY - minY };
  }, GRID_STROKE_COLOR);

const canvasStrokeAspectRatio = async (page: WebViewPage) => {
  const bounds = await canvasStrokeBoundsPx(page);
  return bounds ? bounds.width / bounds.height : null;
};

describe("space-manager", () => {
  it("entering custom dimensions and clicking Create Space renders a 5x4 grid on the canvas", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createSpace(page, {
        name: "My drawer",
        columns: 5,
        rows: 4,
        depth: 2,
      });

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(5 / 4, 1),
        10_000,
      );
    });
  });

  it("creating a second space and switching to it updates the canvas to that space's own resolution", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createSpace(page, {
        name: "First drawer",
        columns: 3,
        rows: 3,
        depth: 2,
      });
      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(1, 1),
        10_000,
      );

      await createSpace(page, {
        name: "Second drawer",
        columns: 6,
        rows: 2,
        depth: 2,
      });
      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(6 / 2, 1),
        10_000,
      );

      const trigger = page.getByTestId("space-switcher-trigger");
      if (await trigger.isVisible()) {
        await trigger.click();
        await page
          .getByTestId("space-switcher-menu")
          .getByRole("button", { name: "First drawer" })
          .click();
      } else {
        await page
          .getByTestId("space-manager")
          .getByRole("button", { name: "First drawer" })
          .click();
      }

      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(1, 1),
        10_000,
      );
    });
  });

  it("accepts fractional inch dimensions with back clearance and excludes custom system", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.waitForSelector('[data-testid="toolbar"]');
      const openButton = page.getByTestId("create-space-open");
      if (await openButton.isVisible()) {
        await openButton.click();
      }

      const systemOptions = await page.evaluate(() => {
        const select = document.querySelector(
          '[data-testid="create-space-system"]',
        ) as HTMLSelectElement | null;
        return select ? Array.from(select.options).map((o) => o.value) : [];
      });
      expect(systemOptions).not.toContain("custom");

      await page.getByTestId("create-space-name").fill("Fractional drawer");
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("15 3/4");
      await page.getByTestId("create-space-rows").fill("10 1/2");
      await page.getByTestId("create-space-depth").fill("3");
      await page.getByTestId("create-space-back-clearance").fill("1 1/2");
      await page.getByTestId("create-space-submit").click();

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(15.75 / 10.5, 1),
        10_000,
      );
    });
  });

  it("selecting a Quick Start preset populates dimensions and standard and renders a packed layout", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.waitForSelector('[data-testid="toolbar"]');
      const openButton = page.getByTestId("create-space-open");
      if (await openButton.isVisible()) {
        await openButton.click();
      }

      await page.getByTestId("create-space-preset-ikea-alex").click();

      await expectLocator(page.getByTestId("create-space-name")).toHaveValue(
        "IKEA Alex",
      );
      await expectLocator(page.getByTestId("create-space-system")).toHaveValue(
        "gridfinity",
      );
      await expectLocator(page.getByTestId("create-space-columns")).toHaveValue(
        "11 1/2",
      );
      await expectLocator(page.getByTestId("create-space-rows")).toHaveValue(
        "20 1/2",
      );
      await expectLocator(page.getByTestId("create-space-depth")).toHaveValue(
        "2 3/4",
      );

      await page.getByTestId("create-space-submit").click();

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await pollPass(
        () => canvasStrokeAspectRatio(page),
        (ratio) => expect(ratio).toBeCloseTo(11.5 / 20.5, 1),
        10_000,
      );
    });
  });

  it("edits space name and back clearance, adjusts drawer count multiplying BOM quantities, and deletes a space", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createSpace(page, {
        name: "Drawer A",
        columns: 10,
        rows: 6,
        depth: 2,
      });

      const binId = "gridfinity-1x1x2";
      await page.getByTestId(`add-bin-${binId}`).click();
      const row = page.getByTestId(`constraint-row-${binId}`);
      await row.getByLabel("Min:").fill("2");
      await row.getByLabel("Max:").fill("2");

      const bomQtyCell = page
        .getByTestId(`bom-row-${binId}`)
        .locator("td")
        .nth(2);
      await expectLocator(bomQtyCell).toHaveText("2");

      await page.getByTestId("space-count-increment").click();
      await expectLocator(bomQtyCell).toHaveText("4");

      await page.getByTestId("space-count-input").fill("3");
      await expectLocator(bomQtyCell).toHaveText("6");

      await page.getByTestId("edit-space-open").click();
      await expectLocator(page.getByTestId("edit-space-dialog")).toBeVisible();
      await page.getByTestId("edit-space-name").fill("Drawer A renamed");
      await page.getByTestId("edit-space-back-clearance").fill("1 1/2");
      await page.getByTestId("edit-space-submit").click();

      await expectLocator(
        page.getByTestId("space-switcher-trigger"),
      ).toContainText("Drawer A renamed");

      await createSpace(page, {
        name: "Drawer B",
        columns: 8,
        rows: 8,
        depth: 2,
      });
      await expectLocator(
        page.getByTestId("space-switcher-trigger"),
      ).toContainText("Drawer B");

      await page.getByTestId("delete-space-open").click();
      await expectLocator(
        page.getByTestId("delete-space-dialog"),
      ).toBeVisible();
      await page.getByTestId("delete-space-confirm").click();

      await expectLocator(
        page.getByTestId("space-switcher-trigger"),
      ).toContainText("Drawer A renamed");

      await page.getByTestId("delete-space-open").click();
      await page.getByTestId("delete-space-confirm").click();

      await expectLocator(page.getByTestId("space-switcher")).toHaveText(
        "No spaces yet",
      );
    });
  });
});
