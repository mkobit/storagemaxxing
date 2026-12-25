import { describe, it } from "bun:test";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const SYSTEMS = ["schaller", "gridfinity", "akromils", "opengrid"] as const;

describe("size-first", () => {
  it("entering only a size shows a suggestion with cost and fill for each system", async () => {
    const baseUrl = await getDefaultBaseUrl();
    await withWebViewPage(baseUrl, async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Size first drawer");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("15 3/4");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();

      for (const system of SYSTEMS) {
        const card = page.getByTestId(`strategy-card-${system}`);
        await expectLocator(card).toContainText("Fill");
        await expectLocator(card).toContainText("Cost");
      }
      await expectLocator(
        page.getByTestId("strategy-card-gridfinity"),
      ).toContainText("Unknown");
      // Each Akro-Mils bin is at least 3 in high, so this space gets none.
      await expectLocator(
        page.getByTestId("strategy-card-akromils"),
      ).toContainText("too tall");
    });
  });
});
