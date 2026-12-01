import { describe, expect, it } from "bun:test";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  pollEqual,
  pollPass,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const STARTER_COLORS = ["#4e79a7", "#f28e2b", "#59a14f", "#e15759"];
const VIEWPORT_MARGIN_PX = 20;

const openDevTools = async (page: WebViewPage) => {
  await page.getByTestId("dev-tools-menu").locator("summary").click();
};

describe("golden-path", () => {
  it("user selects a system and bins and sees a packed layout", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-starter-bins").click();
      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await pollEqual(
        async () =>
          page.evaluate(
            ({ colors, marginPx }) => {
              const canvas = document.querySelector("canvas");
              const ctx = canvas?.getContext("2d");
              if (!canvas || !ctx) return [];
              const { data } = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              );
              const toHex = (v: number) => v.toString(16).padStart(2, "0");
              const found = new Map<string, { maxX: number; maxY: number }>();
              for (let i = 0; i < data.length; i += 4) {
                const hex = `#${toHex(data[i])}${toHex(data[i + 1])}${toHex(data[i + 2])}`;
                if (!colors.includes(hex)) continue;
                const px = (i / 4) % canvas.width;
                const py = Math.floor(i / 4 / canvas.width);
                const cur = found.get(hex) ?? { maxX: 0, maxY: 0 };
                found.set(hex, {
                  maxX: Math.max(cur.maxX, px),
                  maxY: Math.max(cur.maxY, py),
                });
              }
              return [...found.entries()]
                .filter(
                  ([, m]) =>
                    m.maxX <= canvas.width - marginPx &&
                    m.maxY <= canvas.height - marginPx,
                )
                .map(([hex]) => hex)
                .sort();
            },
            { colors: STARTER_COLORS, marginPx: VIEWPORT_MARGIN_PX },
          ),
        [...STARTER_COLORS].sort(),
        10_000,
      );
    });
  });

  it("non-valid pack surfaces a non-valid validity badge", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-tiny-starter-bins").click();
      await expectLocator(page.locator("canvas")).toBeVisible();

      const badge = page.getByTestId("layout-validity-badge");
      await expectLocator(badge).toBeVisible();
      await expectLocator(badge).not.toHaveText("valid");

      const failuresBanner = page.getByTestId("packing-failures-banner");
      await expectLocator(failuresBanner).toBeVisible();
      await expectLocator(failuresBanner).toContainText(
        "Layout constraints not met",
      );
      await expectLocator(failuresBanner).toContainText("hard minimum");
    });
  });

  it("partial pack surfaces a partial validity badge", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-partial-starter-bins").click();
      await expectLocator(page.locator("canvas")).toBeVisible();

      const badge = page.getByTestId("layout-validity-badge");
      await expectLocator(badge).toBeVisible();
      await expectLocator(badge).toHaveText("partial");

      const failuresBanner = page.getByTestId("packing-failures-banner");
      await expectLocator(failuresBanner).toBeVisible();
      await expectLocator(failuresBanner).toContainText("Partial layout");
      await expectLocator(failuresBanner).toContainText("soft minimum");
    });
  });

  it("unresolved bin ID surfaces unresolved count badge", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-unresolved-starter-bins").click();

      const countBadge = page.getByTestId("layout-unresolved-count");
      await expectLocator(countBadge).toBeVisible();
      await expectLocator(countBadge).toHaveText("1 unresolved");
    });
  });

  it("changing a constraint's mode refreshes the validity badge", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-partial-starter-bins").click();

      const badge = page.getByTestId("layout-validity-badge");
      await expectLocator(badge).toHaveText("partial");

      await page
        .getByTestId("constraint-mode-gridfinity-1x1x2")
        .selectOption("off");

      await expectLocator(badge).toHaveText("valid");
      await expectLocator(
        page.getByTestId("packing-failures-banner"),
      ).toHaveCount(0);
    });
  });

  it("sketch state persists across a page reload", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-starter-bins").click();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await pollPass(
        () =>
          page.evaluate(
            () =>
              new Promise<string | null>((resolve) => {
                const req = indexedDB.open("keyval-store");
                req.onsuccess = () => {
                  const getReq = req.result
                    .transaction("keyval", "readonly")
                    .objectStore("keyval")
                    .get("storagemaxxing-db");
                  getReq.onsuccess = () => resolve(getReq.result ?? null);
                  getReq.onerror = () => resolve(null);
                };
                req.onerror = () => resolve(null);
              }),
          ),
        (val) => expect(val).not.toBeNull(),
      );

      await page.reload();

      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );
      await expectLocator(page.locator("canvas")).toBeVisible();
    });
  });

  it("exports and re-imports a sketch to restore the layout", async () => {
    const baseUrl = await getDefaultBaseUrl();
    let exportedPath = "";

    await withWebViewPage(baseUrl, async (page) => {
      await openDevTools(page);
      await page.getByTestId("system-select").selectOption("gridfinity");
      await page.getByTestId("add-starter-bins").click();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      const download = await page.waitForDownload(async () => {
        await page.getByTestId("export-sketch").click();
      });
      expect(download.suggestedFilename()).toBe("storagemaxxing-sketch.json");
      exportedPath = await download.path();
      expect(exportedPath).toBeTruthy();

      await withWebViewPage(baseUrl, async (freshPage) => {
        await freshPage
          .getByTestId("import-sketch-input")
          .setInputFiles(exportedPath);

        await expectLocator(
          freshPage.getByTestId("layout-validity-badge"),
        ).toHaveText("valid");
        await expectLocator(freshPage.locator("canvas")).toBeVisible();
      });
    });
  });
});
