import { describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturePage, parseScreenshotArgs, runCli } from "./screenshot";
import { listRecipeNames } from "./screenshot-recipes";
import type { ServedDist } from "./web-server";
import type { CreateWebViewPageOptions, WebViewPage } from "./webview-page";

function createMockPageFactory(options?: { readonly failOnGoto?: boolean }) {
  const events: string[] = [];

  const createPage = (pageOpts: CreateWebViewPageOptions): WebViewPage => {
    const vp = pageOpts.viewport ?? { width: 1280, height: 800 };
    events.push(`createPage:${vp.width}x${vp.height}`);

    const noopLocator = () => ({
      click: async () => {},
      fill: async () => {},
      selectOption: async () => {},
      isVisible: async () => false,
    });

    return {
      goto: async (url: string) => {
        events.push(`goto:${url}`);
        if (options?.failOnGoto) {
          throw new Error("navigation failed");
        }
      },
      waitForSelector: async (selector: string) => {
        events.push(`wait:${selector}`);
      },
      evaluate: async () => {
        events.push("evaluate");
      },
      screenshot: async ({ path }: { readonly path: string }) => {
        events.push(`screenshot:${path}`);
        writeFileSync(path, "png-bytes");
        return Buffer.from("png-bytes");
      },
      getByTestId: noopLocator,
      getByRole: noopLocator,
      close: () => {
        events.push("page.close");
      },
    } as unknown as WebViewPage;
  };

  return { createPage, events };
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

  it("captures a page with recipe viewport and closes page on success", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "sm-screenshot-"));
    try {
      const { createPage, events } = createMockPageFactory();
      let ranRecipe = false;
      const outPath = join(outDir, "out.png");

      await capturePage(createPage, "http://127.0.0.1:4173", "/demo", outPath, {
        viewport: { width: 390, height: 844 },
        run: async () => {
          ranRecipe = true;
          events.push("recipe.run");
        },
      });

      expect(ranRecipe).toBe(true);
      expect(events).toEqual([
        "createPage:390x844",
        "goto:http://127.0.0.1:4173/demo",
        'wait:[data-testid="toolbar"]',
        "recipe.run",
        "evaluate",
        `screenshot:${outPath}`,
        "page.close",
      ]);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("closes page even when navigation fails", async () => {
    const { createPage, events } = createMockPageFactory({ failOnGoto: true });

    await expect(
      capturePage(createPage, "http://127.0.0.1:4173", "/", "/tmp/unused.png"),
    ).rejects.toThrow("navigation failed");

    expect(events).toContain("page.close");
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
      let closedAll = false;
      const { createPage } = createMockPageFactory();

      await runCli(["--all", "--url=http://127.0.0.1:4173"], {
        createPage,
        closeAll: () => {
          closedAll = true;
        },
        outDir,
        log: (line) => logs.push(line),
      });

      const expectedNames = listRecipeNames();
      expect(logs).toEqual(expectedNames.map((n) => `.screenshots/${n}.png`));
      expect(readdirSync(outDir).sort()).toEqual(
        expectedNames.map((n) => `${n}.png`).sort(),
      );
      expect(closedAll).toBe(true);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("builds dist, captures latest.png + timestamped copy, and stops server", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "sm-screenshot-single-"));
    try {
      const logs: string[] = [];
      let stopped = false;
      let closedAll = false;
      const { createPage } = createMockPageFactory();
      const fakeServed: ServedDist = {
        outDir: "/tmp/unused",
        url: "http://127.0.0.1:4999",
        stop: () => {
          stopped = true;
        },
      };

      await runCli(["/spaces/1"], {
        createPage,
        closeAll: () => {
          closedAll = true;
        },
        serveDist: async () => fakeServed,
        outDir,
        log: (line) => logs.push(line),
      });

      expect(logs).toEqual([".screenshots/latest.png"]);
      const files = readdirSync(outDir);
      expect(files).toContain("latest.png");
      expect(files.length).toBe(2);
      expect(stopped).toBe(true);
      expect(closedAll).toBe(true);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
