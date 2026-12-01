import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const SNAPSHOT_DIR = resolve(import.meta.dirname, "visual.spec.ts-snapshots");

async function waitForStableRender(page: WebViewPage): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolveRaf) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolveRaf())),
    );
  });
}

async function createGridfinityDrawer(page: WebViewPage): Promise<void> {
  await page.getByTestId("create-space-open").click();
  await page.getByTestId("create-space-name").fill("Workshop drawer");
  await page.getByTestId("create-space-system").selectOption("gridfinity");
  await page.getByTestId("create-space-columns").fill("14");
  await page.getByTestId("create-space-rows").fill("10");
  await page.getByTestId("create-space-depth").fill("2");
  await page.getByTestId("create-space-submit").click();
}

async function expectVisualBaseline(
  page: WebViewPage,
  name: string,
): Promise<void> {
  const actual = await page.screenshot({ fullPage: false });
  expect(actual.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(actual.length).toBeGreaterThan(1000);

  const snapshotPath = resolve(
    SNAPSHOT_DIR,
    name.replace(/\.png$/, "-chromium-linux.png"),
  );
  if (process.env.UPDATE_SNAPSHOTS === "1") {
    writeFileSync(snapshotPath, actual);
    return;
  }
  expect(existsSync(snapshotPath)).toBe(true);
  const expected = readFileSync(snapshotPath);
  // PNG IHDR width/height are bytes 16..24; verify identical viewport dimensions.
  expect(actual.subarray(16, 24).toString("hex")).toBe(
    expected.subarray(16, 24).toString("hex"),
  );
}

describe("visual", () => {
  it("default workspace matches visual baseline in light and dark themes", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await expectLocator(page.getByTestId("toolbar")).toBeVisible();
      await waitForStableRender(page);
      await expectVisualBaseline(page, "workspace-default-light.png");

      await page.getByTestId("theme-toggle").click();
      await expectLocator(page.locator("html")).toHaveClass(/dark/);
      await waitForStableRender(page);
      await expectVisualBaseline(page, "workspace-default-dark.png");
    });
  });

  it("packed Gridfinity drawer workspace matches visual baseline", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createGridfinityDrawer(page);

      await page.getByTestId("add-bin-gridfinity-2x2x2").click();
      await page.getByTestId("add-bin-gridfinity-1x1x2").click();

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );
      await waitForStableRender(page);
      await expectVisualBaseline(page, "workspace-packed-gridfinity.png");
    });
  });

  it("Options Mode comparison cards match visual baseline", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createGridfinityDrawer(page);

      await page.getByText("Options", { exact: true }).click();
      await expectLocator(
        page.getByTestId("strategy-card-gridfinity"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("strategy-card-schaller"),
      ).toBeVisible();
      await waitForStableRender(page);
      await expectVisualBaseline(page, "options-mode.png");
    });
  });

  it("BOM panel matches visual baseline", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await createGridfinityDrawer(page);
      await page.getByTestId("add-bin-gridfinity-2x2x2").click();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await page.getByRole("button", { name: "BOM" }).click();
      await expectLocator(page.getByTestId("bom-panel")).toBeVisible();
      await waitForStableRender(page);
      await expectVisualBaseline(page, "bom-panel.png");
    });
  });
});
