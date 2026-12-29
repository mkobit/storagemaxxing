// Steps that more than one journey uses. Each step finds controls by role,
// accessible name, or visible text, as the user sees them.
import type { WebViewLocator, WebViewPage } from "../scripts/webview-page";
import { expectLocator, pollPass } from "./webview-test";

export type DrawerSize = {
  readonly name: string;
  /** Leave out to compare all systems. */
  readonly system?: "gridfinity" | "akromils" | "schaller" | "opengrid";
  readonly width: string;
  readonly depth: string;
  readonly height: string;
};

export type SystemLabel = "Gridfinity" | "Akro-Mils" | "Schaller" | "OpenGrid";

export const enterDrawer = async (
  page: WebViewPage,
  drawer: DrawerSize,
): Promise<void> => {
  await page.getByRole("button", { name: "+ New space" }).click();
  const dialog = page.getByRole("dialog", { name: "Create space" });
  await dialog.getByLabel("Space name").fill(drawer.name);
  await dialog.getByLabel("Storage system").selectOption(drawer.system ?? "");
  await dialog.getByLabel("Width (in)").fill(drawer.width);
  await dialog.getByLabel("Depth (in)").fill(drawer.depth);
  await dialog.getByLabel("Height (in)").fill(drawer.height);
  await dialog.getByRole("button", { name: "Create space" }).click();
  await expectLocator(dialog).toBeHidden();
};

export const openView = async (
  page: WebViewPage,
  name: "Layout" | "BOM" | "Options" | "Canvas" | "Constraints",
): Promise<void> => {
  await page.getByRole("tab", { name, exact: true }).click();
};

export const systemCard = (
  page: WebViewPage,
  system: SystemLabel,
): WebViewLocator => page.getByRole("group", { name: system, exact: true });

/** The number of bins that a comparison card reports. */
export const binsOnCard = async (
  page: WebViewPage,
  system: SystemLabel,
): Promise<number> => {
  const card = systemCard(page, system);
  await expectLocator(card).toContainText(/Bins\d+Accessories/);
  const match = /Bins(\d+)Accessories/.exec(await card.textContent());
  return Number(match?.[1]);
};

/** The row of one bin that the user added to the drawer. */
export const chosenBin = (page: WebViewPage, name: string): WebViewLocator =>
  page.getByRole("group", { name, exact: true });

export const addExactly = async (
  page: WebViewPage,
  name: string,
  count: number,
): Promise<void> => {
  await page.getByRole("button", { name: `Add ${name}`, exact: true }).click();
  const row = chosenBin(page, name);
  await row.getByLabel("Min:").fill(String(count));
  await row.getByLabel("Max:").fill(String(count));
};

export const expectLayoutStatus = async (
  page: WebViewPage,
  status: "valid" | "partial" | "invalid",
): Promise<void> => {
  await expectLocator(page.getByText(status, { exact: true })).toBeVisible();
};

/** The quantity that the bill of materials lists for one SKU. */
export const expectBomQuantity = async (
  page: WebViewPage,
  sku: string,
  quantity: number,
): Promise<void> => {
  await expectLocator(
    page
      .getByRole("row", { name: new RegExp(`^${sku}`) })
      .getByRole("cell")
      .nth(2),
  ).toHaveText(String(quantity));
};

export const copyShareLink = async (page: WebViewPage): Promise<string> => {
  await page.grantClipboardPermissions();
  await page.getByRole("button", { name: "Copy link" }).click();
  await expectLocator(page.getByText("Copied", { exact: true })).toBeVisible();
  let link = "";
  await pollPass(
    async () => await page.evaluate(() => navigator.clipboard.readText()),
    (text) => {
      if (!text.includes("#sketch=")) throw new Error(`No link yet: ${text}`);
      link = text;
    },
  );
  return link;
};
