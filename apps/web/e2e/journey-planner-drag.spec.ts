import { describe, expect, it } from "bun:test";
import type { WebViewLocator, WebViewPage } from "../scripts/webview-page";
import {
  expectLocator,
  getDefaultBaseUrl,
  registerWebViewCleanup,
  withWebViewPage,
} from "./webview-test";

registerWebViewCleanup();

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

type Input = "mouse" | "touch";

const sendPointer = async (
  page: WebViewPage,
  input: Input,
  phase: "start" | "move" | "end",
  at: { readonly x: number; readonly y: number },
): Promise<void> => {
  if (input === "touch") {
    const type = { start: "touchStart", move: "touchMove", end: "touchEnd" };
    await page.view.cdp("Input.dispatchTouchEvent", {
      type: type[phase],
      touchPoints: phase === "end" ? [] : [at],
    });
    return;
  }
  const type = {
    start: "mousePressed",
    move: "mouseMoved",
    end: "mouseReleased",
  };
  await page.view.cdp("Input.dispatchMouseEvent", {
    type: type[phase],
    ...at,
    button: "left",
    buttons: phase === "end" ? 0 : 1,
    clickCount: 1,
  });
};

/** Drag from the middle of an element, by parts of its own size. */
const drag = async (
  page: WebViewPage,
  input: Input,
  target: WebViewLocator,
  by: { readonly x: number; readonly y: number },
): Promise<void> => {
  const box = await target.boundingBox();
  if (box === null) throw new Error("Nothing to drag");
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await sendPointer(page, input, "start", from);
  const steps = 5;
  for (let step = 1; step <= steps; step += 1) {
    await sendPointer(page, input, "move", {
      x: from.x + (by.x * box.width * step) / steps,
      y: from.y + (by.y * box.height * step) / steps,
    });
  }
  await sendPointer(page, input, "end", from);
};

const inDrawer = (page: WebViewPage): WebViewLocator =>
  page.getByRole("group", { name: "Drawer from above" }).getByRole("button");

const placesOf = async (page: WebViewPage) => {
  const bins = inDrawer(page);
  const count = await bins.count();
  const places = [];
  for (let index = 0; index < count; index += 1) {
    const box = await bins.nth(index).boundingBox();
    places.push(`${Math.round(box?.x ?? 0)},${Math.round(box?.y ?? 0)}`);
  }
  return places.toSorted();
};

const VIEWPORTS = [
  { input: "mouse", viewport: { width: 1280, height: 800 } },
  { input: "touch", viewport: { width: 390, height: 844 } },
] as const;

describe("journey: move bins by hand in the planner", () => {
  for (const { input, viewport } of VIEWPORTS) {
    it(`drags with ${input}, corrects an overlap, and keeps the result after a reload`, async () => {
      const baseUrl = await getDefaultBaseUrl();
      await withWebViewPage(
        new URL("/?planner", baseUrl).href,
        async (page) => {
          const undo = page.getByRole("button", { name: "Undo" });
          await expectLocator(inDrawer(page)).toHaveCount(11);
          const start = await placesOf(page);

          // A bin on top of another one stays there, and the app says why.
          const large = inDrawer(page).first();
          await drag(page, input, large, { x: 0.5, y: 0 });
          await expectLocator(page.getByText(/overlap/)).toBeVisible();
          const overlapping = await placesOf(page);
          expect(
            start.filter((place) => !overlapping.includes(place)),
          ).toHaveLength(1);

          await page
            .getByRole("button", { name: /^(Move|Take) .* (aside|out)$/ })
            .click();
          await expectLocator(page.getByText(/overlap/)).toHaveCount(0);
          await undo.click();
          await undo.click();
          await expectLocator(page.getByText(/11 bins/)).toBeVisible();
          expect(await placesOf(page)).toEqual(start);

          // Out of the drawer: the bin goes back to the inventory.
          await drag(page, input, inDrawer(page).first(), { x: 0, y: 6 });
          await expectLocator(page.getByText(/10 bins/)).toBeVisible();

          // Into another drawer, where it has a free place.
          await page.getByRole("button", { name: "Drawer 3" }).click();
          await expectLocator(page.getByText(/0 bins/)).toBeVisible();
          await page.getByRole("button", { name: /1 left/ }).click();
          await expectLocator(page.getByText(/1 bin ·/)).toBeVisible();
          await drag(page, input, inDrawer(page), { x: 0.5, y: -0.5 });
          const moved = await placesOf(page);
          expect((await page.runAxe(WCAG_TAGS)).violations).toEqual([]);

          await expectLocator(page.getByText("Not saved")).toHaveCount(0);
          await page.reload();
          await page.getByRole("button", { name: "Drawer 3" }).click();
          await expectLocator(inDrawer(page)).toHaveCount(1);
          expect(await placesOf(page)).toEqual(moved);
        },
        { viewport },
      );
    });
  }
});
