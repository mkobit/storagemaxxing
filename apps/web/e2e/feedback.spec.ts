import { describe, expect, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

describe("feedback", () => {
  it("Feedback popover copies repro JSON, links to GitHub issues, and closes on Escape or outside click", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("feedback-trigger").click();
      await expectLocator(page.getByTestId("feedback-popover")).toBeVisible();

      const issueLink = page.getByTestId("open-github-issue");
      await expectLocator(issueLink).toHaveAttribute(
        "href",
        /^https:\/\/github\.com\/mkobit\/storagemaxxing\/issues\/new\?/,
      );

      await page.grantClipboardPermissions();
      await page.getByTestId("copy-repro-json").click();
      await expectLocator(page.getByTestId("copy-repro-json")).toHaveText(
        "Copied",
      );

      const clipboardText = await page.evaluate(() =>
        navigator.clipboard.readText(),
      );
      const parsed = JSON.parse(clipboardText) as {
        spacesCount: number;
        activeSpace: unknown;
        viewport: { width: number; height: number };
        url: string;
        userAgent: string;
      };
      expect(typeof parsed.spacesCount).toBe("number");
      expect(parsed.viewport.width).toBeGreaterThan(0);
      expect(parsed.viewport.height).toBeGreaterThan(0);
      expect(parsed.url).toContain("http");
      expect(parsed.userAgent.length).toBeGreaterThan(0);

      await page.keyboard.press("Escape");
      await expectLocator(page.getByTestId("feedback-popover")).toBeHidden();

      await page.getByTestId("feedback-trigger").click();
      await expectLocator(page.getByTestId("feedback-popover")).toBeVisible();

      await page.getByRole("heading", { name: "Storagemaxxing" }).click();
      await expectLocator(page.getByTestId("feedback-popover")).toBeHidden();
    });
  });
});
