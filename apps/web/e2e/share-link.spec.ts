import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("shareable URL link", () => {
  it("copies a shareable link for the active space and restores it on load", async () => {
    const baseUrl = await getDefaultBaseUrl();
    const spaceName = "Shared drawer";
    const binId = "gridfinity-1x1x2";
    const count = 4;

    let shareUrl = "";
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await expectLocator(page.getByTestId("create-space-form")).toBeVisible();

      await page.getByTestId("create-space-name").fill(spaceName);
      await page.getByTestId("create-space-system").selectOption("gridfinity");
      await page.getByTestId("create-space-columns").fill("8");
      await page.getByTestId("create-space-rows").fill("6");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();
      await expectLocator(page.getByTestId("create-space-form")).toBeHidden();

      await page.getByTestId(`add-bin-${binId}`).click();
      const row = page.getByTestId(`constraint-row-${binId}`);
      await row.getByLabel("Min:").fill(String(count));
      await row.getByLabel("Max:").fill(String(count));
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );

      await page.grantClipboardPermissions();
      await page.getByTestId("copy-share-link").click();
      await expectLocator(page.getByTestId("copy-share-status")).toHaveText(
        "Copied",
      );

      shareUrl = await page.evaluate(() => navigator.clipboard.readText());
      expect(shareUrl).toContain("#sketch=");
    });

    await withWebViewPage(shareUrl, async (restoredPage) => {
      await expectLocator(
        restoredPage.getByTestId("layout-validity-badge"),
      ).toHaveText("valid");
      await expectLocator(
        restoredPage
          .getByTestId("space-manager")
          .getByRole("button", { name: spaceName }),
      ).toBeVisible();

      const row = restoredPage.getByTestId(`constraint-row-${binId}`);
      await expectLocator(row).toBeVisible();
      await expectLocator(row.getByLabel("Min:")).toHaveValue(String(count));
      await expectLocator(row.getByLabel("Max:")).toHaveValue(String(count));
    });
  });
});
