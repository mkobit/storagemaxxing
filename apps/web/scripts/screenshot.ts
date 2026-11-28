import { chromium, type Browser } from "@playwright/test";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  listRecipeNames,
  resolveRecipe,
  resolveRecipeViewport,
  type ScreenshotRecipe,
} from "./screenshot-recipes";
import { buildAndServeDist, parseUrlArg, type ServedDist } from "./web-server";

const WEB_ROOT = resolve(import.meta.dirname, "..");
const OUT_DIR = resolve(import.meta.dirname, "../../..", ".screenshots");
const PAGE_TIMEOUT_MS = 15_000;
const OVERALL_TIMEOUT_MS = 180_000;

const SCREENSHOT_USAGE = [
  "Usage: bun run --cwd apps/web screenshot [options] [route]",
  "",
  "Options:",
  "  --all              Capture every screenshot recipe",
  "  --recipe <name>    Capture a single named recipe (or --recipe=<name>)",
  "  --list-recipes     Print available recipe names and exit",
  "  --url <url>        Target a running server instead of building dist (or --url=<url>)",
  "  --help             Show this help message and exit",
].join("\n");

export type ScreenshotCliArgs = {
  readonly all: boolean;
  readonly help: boolean;
  readonly listRecipes: boolean;
  readonly recipeName: string | undefined;
  readonly route: string;
  readonly targetUrl: string | undefined;
};

export function parseScreenshotArgs(
  args: readonly string[],
): ScreenshotCliArgs {
  const help = args.includes("--help") || args.includes("-h");
  const listRecipes = args.includes("--list-recipes");
  const all = args.includes("--all");

  if (help || listRecipes) {
    return {
      all: false,
      help,
      listRecipes,
      recipeName: undefined,
      route: "/",
      targetUrl: undefined,
    };
  }

  let recipeName: string | undefined;
  let route = "/";

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--url") {
      i += 1;
      continue;
    }
    if (arg.startsWith("--url=")) {
      continue;
    }
    if (arg === "--recipe") {
      const value = args[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--recipe requires a recipe name");
      }
      recipeName = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("--recipe=")) {
      const value = arg.slice("--recipe=".length);
      if (!value) {
        throw new Error("--recipe requires a recipe name");
      }
      recipeName = value;
      continue;
    }
    if (!arg.startsWith("--") && route === "/") {
      route = arg.startsWith("/") ? arg : `/${arg}`;
    }
  }

  const targetUrl = parseUrlArg(args);

  if (all && recipeName !== undefined) {
    throw new Error("Cannot combine --all with --recipe");
  }

  if (recipeName !== undefined) {
    resolveRecipe(recipeName);
  }

  return { all, help, listRecipes, recipeName, route, targetUrl };
}

async function capturePage(
  browser: Browser,
  baseUrl: string,
  route: string,
  outPath: string,
  recipe?: ScreenshotRecipe,
): Promise<void> {
  const viewport = resolveRecipeViewport(recipe);
  const context = await browser.newContext({ viewport });

  try {
    const page = await context.newPage();
    const targetUrl = new URL(route, `${baseUrl}/`).toString();
    await page.goto(targetUrl, {
      waitUntil: "domcontentloaded",
      timeout: PAGE_TIMEOUT_MS,
    });
    await page.waitForSelector('[data-testid="toolbar"]', {
      timeout: PAGE_TIMEOUT_MS,
    });

    if (recipe !== undefined) {
      await recipe.run(page);
    }

    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolveRaf) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolveRaf());
        });
      });
    });
    await page.screenshot({ path: outPath, fullPage: true });
  } finally {
    await context.close();
  }
}

async function runCli(args: readonly string[]): Promise<void> {
  const parsed = parseScreenshotArgs(args);

  if (parsed.help) {
    console.log(SCREENSHOT_USAGE);
    return;
  }

  if (parsed.listRecipes) {
    for (const name of listRecipeNames()) {
      console.log(name);
    }
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });

  const controller = new AbortController();
  let served: ServedDist | undefined;
  let browser: Browser | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error(
        `Screenshot capture timed out after ${OVERALL_TIMEOUT_MS}ms`,
      );
      controller.abort(error);
      reject(error);
    }, OVERALL_TIMEOUT_MS);
  });

  const execute = async (): Promise<void> => {
    served = parsed.targetUrl
      ? undefined
      : await buildAndServeDist({
          webRoot: WEB_ROOT,
          signal: controller.signal,
        });
    const baseUrl = parsed.targetUrl ?? served?.url ?? "";

    browser = await chromium.launch();

    if (parsed.all) {
      for (const name of listRecipeNames()) {
        const recipe = resolveRecipe(name);
        const outPath = resolve(OUT_DIR, `${name}.png`);
        await capturePage(browser, baseUrl, parsed.route, outPath, recipe);
        console.log(`.screenshots/${name}.png`);
      }
      return;
    }

    const recipe =
      parsed.recipeName !== undefined
        ? resolveRecipe(parsed.recipeName)
        : undefined;
    const latestPath = resolve(OUT_DIR, "latest.png");
    await capturePage(browser, baseUrl, parsed.route, latestPath, recipe);

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    copyFileSync(latestPath, resolve(OUT_DIR, `${timestamp}.png`));
    console.log(".screenshots/latest.png");
  };

  try {
    await Promise.race([execute(), timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    controller.abort();
    await browser?.close();
    served?.stop();
  }
}

if (import.meta.main) {
  try {
    await runCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
