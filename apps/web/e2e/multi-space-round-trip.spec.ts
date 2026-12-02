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

const SPACES = [
  {
    name: "Top drawer",
    columns: 10,
    rows: 6,
    depth: 2,
    binId: "gridfinity-1x1x2",
    count: 6,
  },
  {
    name: "Bottom drawer",
    columns: 8,
    rows: 8,
    depth: 2,
    binId: "gridfinity-2x2x2",
    count: 4,
  },
] as const;

const createSpace = async (
  page: WebViewPage,
  options: { name: string; columns: number; rows: number; depth: number },
) => {
  const form = page.getByTestId("create-space-form");
  if (!(await form.isVisible())) {
    await page.getByTestId("create-space-open").click();
    await expectLocator(form).toBeVisible();
  }
  await page.getByTestId("create-space-name").fill(options.name);
  await page.getByTestId("create-space-system").selectOption("gridfinity");
  await page.getByTestId("create-space-columns").fill(String(options.columns));
  await page.getByTestId("create-space-rows").fill(String(options.rows));
  await page.getByTestId("create-space-depth").fill(String(options.depth));
  await page.getByTestId("create-space-submit").click();
  await expectLocator(form).toBeHidden();
};

const addBinWithExactCount = async (
  page: WebViewPage,
  binId: string,
  count: number,
) => {
  await page.getByTestId(`add-bin-${binId}`).click();
  const row = page.getByTestId(`constraint-row-${binId}`);
  await row.getByLabel("Min:").fill(String(count));
  await row.getByLabel("Max:").fill(String(count));
};

const buildBothSpaces = async (page: WebViewPage) => {
  for (const space of SPACES) {
    await createSpace(page, space);
    await addBinWithExactCount(page, space.binId, space.count);
    await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
      "valid",
    );
  }
};

const assertSpaceRestored = async (
  page: WebViewPage,
  space: (typeof SPACES)[number],
) => {
  const trigger = page.getByTestId("space-switcher-trigger");
  if (await trigger.isVisible()) {
    const text = await trigger.textContent();
    if (!text?.includes(space.name)) {
      await trigger.click();
      await page
        .getByTestId("space-switcher-menu")
        .getByRole("button", { name: space.name })
        .click();
    }
  } else {
    await page
      .getByTestId("space-manager")
      .getByRole("button", { name: space.name })
      .click();
  }

  await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
    "valid",
  );
  await expectLocator(page.locator("canvas")).toBeVisible();

  const row = page.getByTestId(`constraint-row-${space.binId}`);
  await expectLocator(row).toBeVisible();
  await expectLocator(row.getByLabel("Min:")).toHaveValue(String(space.count));
  await expectLocator(row.getByLabel("Max:")).toHaveValue(String(space.count));
};

const waitForIndexedDbWrite = (page: WebViewPage) =>
  pollPass(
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

describe("multi-space-round-trip", () => {
  it("multi-space sketch persists across a page reload", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await buildBothSpaces(page);
      await waitForIndexedDbWrite(page);

      await page.reload();
      await expectLocator(
        page.getByTestId("space-switcher-trigger"),
      ).toBeVisible();

      for (const space of SPACES) {
        await assertSpaceRestored(page, space);
      }
    });
  });

  it("exports and re-imports a multi-space sketch to restore every space exactly", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await buildBothSpaces(page);

      const download = await page.waitForDownload(async () => {
        await page.getByTestId("export-sketch").click();
      });
      const exportedPath = await download.path();
      expect(exportedPath).toBeTruthy();

      await withWebViewPage(baseUrl, async (freshPage) => {
        await freshPage
          .getByTestId("import-sketch-input")
          .setInputFiles(exportedPath);

        for (const space of SPACES) {
          await assertSpaceRestored(freshPage, space);
        }
      });
    });
  });
});
