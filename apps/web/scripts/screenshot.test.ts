import { describe, expect, it } from "bun:test";
import type { Browser, Page } from "@playwright/test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturePage, parseScreenshotArgs, runCli } from "./screenshot";
import { listRecipeNames } from "./screenshot-recipes";
import type { ServedDist } from "./web-server";

function createMockBrowser(options?: { readonly failOnGoto?: boolean }) {
  const events: string[] = [];

  const browser = {
    newContext: async ({
      viewport,
    }: {
      readonly viewport: { readonly width: number; readonly height: number };
    }) => {
      events.push(`newContext:${viewport.width}x${viewport.height}`);
      return {
        newPage: async () => ({
          goto: async (url: string) => {
            events.push(`goto:${url}`);
            if (options?.failOnGoto) {
              throw new Error("navigation failed");
            }
          },
          waitForSelector: async (selector: string) => {
            events.push(`wait:${selector}`);
            return null;
          },
          evaluate: async () => {
            events.push("evaluate");
          },
          screenshot: async ({ path }: { readonly path: string }) => {
            events.push(`screenshot:${path}`);
            writeFileSync(path, "png-bytes");
          },
        }),
        close: async () => {
          events.push("context.close");
        },
      };
    },
    close: async () => {
      events.push("browser.close");
    },
  } as unknown as Browser;

  return { browser, events };
}

describe("screenshot", () => {
  it("parses space-separated --url flag", () => {
    expect(
      parseScreenshotArgs(["--url", "http://127.0.0.1:4173", "spaces/2"]),
    ).toEqual({
      all: false,
      help: false,
      listRecipes: false,
      recipeName: undefined,
      route: "/spaces/2",
      targetUrl: "http://127.0.0.1:4173",
    });
  });

  it("captures a page with recipe viewport and closes context on success", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "sm-screenshot-"));
    try {
      const { browser, events } = createMockBrowser();
      let ranRecipe = false;
      const outPath = join(outDir, "out.png");

      await capturePage(browser, "http://127.0.0.1:4173", "/demo", outPath, {
        viewport: { width: 390, height: 844 },
        run: async (_page: Page) => {
          ranRecipe = true;
          events.push("recipe.run");
        },
      });

      expect(ranRecipe).toBe(true);
      expect(events).toEqual([
        "newContext:390x844",
        "goto:http://127.0.0.1:4173/demo",
        'wait:[data-testid="toolbar"]',
        "recipe.run",
        "evaluate",
        `screenshot:${outPath}`,
        "context.close",
      ]);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("closes browser context even when navigation fails", async () => {
    const { browser, events } = createMockBrowser({ failOnGoto: true });

    await expect(
      capturePage(browser, "http://127.0.0.1:4173", "/", "/tmp/unused.png"),
    ).rejects.toThrow("navigation failed");

    expect(events).toContain("context.close");
  });

  it("prints usage for --help and recipe names for --list-recipes", async () => {
    const helpLines: string[] = [];
    await runCli(["--help"], { log: (line) => helpLines.push(line) });
    expect(helpLines.join("\n")).toContain("Usage:");

    const recipeLines: string[] = [];
    await runCli(["--list-recipes"], { log: (line) => recipeLines.push(line) });
    expect(recipeLines).toEqual([...listRecipeNames()]);
  });

  it("captures all recipes when --all and --url are passed", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "sm-screenshot-all-"));
    try {
      const logs: string[] = [];
      const { browser, events } = createMockBrowser();
      // Stub recipe actions by intercepting newPage? Instead, recipes call getByTestId/getByRole/waitForSelector.
      // Let's provide a page with those locator methods on the mock browser for --all:
      const pageCapableBrowser = {
        ...browser,
        newContext: async (opts: {
          readonly viewport: {
            readonly width: number;
            readonly height: number;
          };
        }) => {
          const ctx = await browser.newContext(opts);
          const origNewPage = ctx.newPage.bind(ctx);
          return {
            ...ctx,
            newPage: async () => {
              const p = await origNewPage();
              const noopLocator = () => ({
                click: async () => {},
                fill: async () => {},
                selectOption: async () => {},
              });
              return Object.assign(p, {
                getByTestId: noopLocator,
                getByRole: noopLocator,
              });
            },
          };
        },
      } as unknown as Browser;

      await runCli(["--all", "--url=http://127.0.0.1:4173"], {
        launchBrowser: async () => pageCapableBrowser,
        outDir,
        log: (line) => logs.push(line),
      });

      const expectedNames = listRecipeNames();
      expect(logs).toEqual(expectedNames.map((n) => `.screenshots/${n}.png`));
      expect(readdirSync(outDir).sort()).toEqual(
        expectedNames.map((n) => `${n}.png`).sort(),
      );
      expect(events).toContain("browser.close");
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("builds dist, captures latest.png + timestamped copy, and stops server", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "sm-screenshot-single-"));
    try {
      const logs: string[] = [];
      let stopped = false;
      const { browser, events } = createMockBrowser();
      const fakeServed: ServedDist = {
        outDir: "/tmp/unused",
        url: "http://127.0.0.1:4999",
        stop: () => {
          stopped = true;
        },
      };

      await runCli(["/spaces/1"], {
        launchBrowser: async () => browser,
        serveDist: async () => fakeServed,
        outDir,
        log: (line) => logs.push(line),
      });

      expect(logs).toEqual([".screenshots/latest.png"]);
      const files = readdirSync(outDir);
      expect(files).toContain("latest.png");
      expect(files.length).toBe(2);
      expect(stopped).toBe(true);
      expect(events).toContain("browser.close");
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
