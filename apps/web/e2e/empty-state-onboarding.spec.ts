import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("empty-state-onboarding", () => {
  it("first-visit empty state loads a valid packed canvas in 1 click via Try sample drawer", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await expectLocator(
        page.getByTestId("empty-state-onboarding"),
      ).toBeVisible();
      await expectLocator(
        page.getByTestId("empty-state-create-space"),
      ).toHaveText("+ Create your first space");
      await expectLocator(
        page.getByTestId("empty-state-try-sample"),
      ).toHaveText("Try sample drawer");

      await page.getByTestId("empty-state-try-sample").click();

      await expectLocator(page.locator("canvas")).toBeVisible();
      await expectLocator(page.getByTestId("layout-validity-badge")).toHaveText(
        "valid",
      );
    });
  });

  it("first-visit empty state opens Create space dialog from + Create your first space", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("empty-state-create-space").click();

      await expectLocator(page.getByRole("dialog")).toBeVisible();
      await expectLocator(page.getByTestId("create-space-form")).toBeVisible();
    });
  });
});
