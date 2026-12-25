import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { diffPngBuffers } from "./png-diff";
import { listRecipeNames, resolveRecipe } from "./screenshot-recipes";
import { capturePage } from "./screenshot";
import { buildAndServeDist, type ServedDist } from "./web-server";
import { closeAllWebViews, WebViewPage } from "./webview-page";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");
const OUT_DIR = resolve(REPO_ROOT, ".screenshots/compare");

const USAGE = [
  "Usage: bun run compare -- --base=<ref> [options]",
  "",
  "Captures every recipe for two versions of the app and writes",
  ".screenshots/compare/report.md. The recipes of this checkout drive both.",
  "",
  "Options:",
  "  --base <ref>     Git ref for the before images (required)",
  "  --head <ref>     Git ref for the after images (default: the working tree)",
  "  --recipe <name>  Compare only this recipe (repeatable)",
  "  --help           Show this help message and exit",
].join("\n");

export type CompareArgs = {
  readonly help: boolean;
  readonly base: string;
  readonly head: string | undefined;
  readonly recipes: readonly string[];
};

export function parseCompareArgs(args: readonly string[]): CompareArgs {
  const { values } = parseArgs({
    args: [...args],
    options: {
      base: { type: "string" },
      head: { type: "string" },
      recipe: { type: "string", multiple: true },
      help: { type: "boolean", short: "h" },
    },
  });
  const help = values.help ?? false;
  if (!help && !values.base) {
    throw new Error("--base=<ref> is required");
  }
  const recipes = values.recipe ?? listRecipeNames();
  recipes.forEach(resolveRecipe);
  return { help, base: values.base ?? "", head: values.head, recipes };
}

/** `error` is set when the recipe did not finish on that side. */
export type Capture = {
  readonly error?: string;
};

export type RecipeComparison = {
  readonly name: string;
  readonly base: Capture;
  readonly head: Capture;
  readonly diff?: {
    readonly diffPixels: number;
    readonly diffRatio: number;
    readonly dimensionMismatch: boolean;
  };
};

const isDifferent = (item: RecipeComparison): boolean =>
  item.diff === undefined ||
  item.diff.dimensionMismatch ||
  item.diff.diffPixels > 0;

const describeDiff = (item: RecipeComparison): string => {
  if (item.diff === undefined) {
    return "Not compared.";
  }
  if (item.diff.dimensionMismatch) {
    return "The image size changed.";
  }
  if (item.diff.diffPixels === 0) {
    return "No difference.";
  }
  const percent = (item.diff.diffRatio * 100).toFixed(2);
  return `${item.diff.diffPixels} pixels differ (${percent}%).`;
};

const describeSide = (
  side: "base" | "head",
  name: string,
  capture: Capture,
): string =>
  capture.error === undefined
    ? `![${name}, ${side}](${side}/${name}.png)`
    : `Not captured: ${capture.error.replaceAll(/\s+/g, " ").replaceAll("|", "\\|")}`;

const formatSection = (item: RecipeComparison): string =>
  [
    `## ${item.name}`,
    "",
    describeDiff(item),
    "",
    "| Before | After |",
    "| --- | --- |",
    `| ${describeSide("base", item.name, item.base)} | ${describeSide("head", item.name, item.head)} |`,
    "",
    "Verdict:",
  ].join("\n");

export function formatReport(
  labels: { readonly base: string; readonly head: string },
  items: readonly RecipeComparison[],
): string {
  const changed = items.filter(isDifferent);
  const unchanged = items.filter((item) => !isDifferent(item));
  const summary =
    changed.length === 0
      ? "No differences."
      : `${changed.length} of ${items.length} recipes differ.`;
  return `${[
    "# Visual comparison",
    "",
    `Before: ${labels.base}. After: ${labels.head}.`,
    "",
    summary,
    "",
    // The recipes that differ come first, because they need a decision.
    [...changed, ...unchanged].map(formatSection).join("\n\n"),
  ].join("\n")}\n`;
}

const run = async (cmd: readonly string[], cwd: string): Promise<string> => {
  const proc = Bun.spawn([...cmd], {
    cwd,
    stdout: "pipe",
    stderr: "inherit",
  });
  const [exitCode, stdout] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
  ]);
  if (exitCode !== 0) {
    throw new Error(`"${cmd.join(" ")}" exited with code ${exitCode}`);
  }
  return stdout.trim();
};

export type Side = {
  readonly label: string;
  readonly served: ServedDist;
  readonly dispose: () => Promise<void>;
};

const serveWorkingTree = async (): Promise<Side> => {
  const served = await buildAndServeDist({
    webRoot: resolve(REPO_ROOT, "apps/web"),
  });
  return {
    label: "the working tree",
    served,
    dispose: async () => served.stop(),
  };
};

const serveRef = async (ref: string, slot: string): Promise<Side> => {
  const commit = await run(
    ["git", "rev-parse", "--verify", `${ref}^{commit}`],
    REPO_ROOT,
  );
  const dir = resolve(REPO_ROOT, `.worktrees/compare-${slot}-${process.pid}`);
  await run(["git", "worktree", "add", "--detach", dir, commit], REPO_ROOT);
  const removeWorktree = async (): Promise<void> => {
    await run(["git", "worktree", "remove", "--force", dir], REPO_ROOT);
  };
  try {
    await run(["bun", "install", "--frozen-lockfile"], dir);
    const served = await buildAndServeDist({
      webRoot: resolve(dir, "apps/web"),
    });
    return {
      label: `\`${ref}\` (${commit.slice(0, 7)})`,
      served,
      dispose: async () => {
        served.stop();
        await removeWorktree();
      },
    };
  } catch (error) {
    await removeWorktree();
    throw error;
  }
};

export type CompareDeps = {
  readonly serve?: (ref: string | undefined, slot: string) => Promise<Side>;
  readonly createPage?: typeof WebViewPage.create;
  readonly closeAll?: () => void;
  readonly outDir?: string;
  readonly log?: (message: string) => void;
};

const serveSide = (ref: string | undefined, slot: string): Promise<Side> =>
  ref === undefined ? serveWorkingTree() : serveRef(ref, slot);

const resolveDeps = (deps: CompareDeps): Required<CompareDeps> => ({
  serve: serveSide,
  createPage: WebViewPage.create,
  closeAll: closeAllWebViews,
  outDir: OUT_DIR,
  log: console.log,
  ...deps,
});

const capture = async (
  deps: Required<CompareDeps>,
  side: Side,
  name: string,
  outPath: string,
): Promise<Capture> => {
  try {
    await capturePage(
      deps.createPage,
      side.served.url,
      "/",
      outPath,
      resolveRecipe(name),
    );
    return {};
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
};

const compareRecipe = async (
  deps: Required<CompareDeps>,
  sides: { readonly base: Side; readonly head: Side },
  name: string,
): Promise<RecipeComparison> => {
  const basePath = resolve(deps.outDir, "base", `${name}.png`);
  const headPath = resolve(deps.outDir, "head", `${name}.png`);
  const base = await capture(deps, sides.base, name, basePath);
  const head = await capture(deps, sides.head, name, headPath);
  if (base.error !== undefined || head.error !== undefined) {
    return { name, base, head };
  }
  const diff = diffPngBuffers(
    await Bun.file(headPath).bytes(),
    await Bun.file(basePath).bytes(),
  );
  return { name, base, head, diff };
};

const writeReport = async (
  deps: Required<CompareDeps>,
  recipes: readonly string[],
  sides: { readonly base: Side; readonly head: Side },
): Promise<readonly RecipeComparison[]> => {
  // Images from an earlier run must not appear as results of this run.
  rmSync(deps.outDir, { recursive: true, force: true });
  mkdirSync(resolve(deps.outDir, "base"), { recursive: true });
  mkdirSync(resolve(deps.outDir, "head"), { recursive: true });

  const items: RecipeComparison[] = [];
  for (const name of recipes) {
    const item = await compareRecipe(deps, sides, name);
    deps.log(`${name}: ${describeDiff(item)}`);
    items.push(item);
  }
  const labels = { base: sides.base.label, head: sides.head.label };
  const report = resolve(deps.outDir, "report.md");
  writeFileSync(report, formatReport(labels, items));
  deps.log(report);
  return items;
};

const assertHeadCaptured = (items: readonly RecipeComparison[]): void => {
  const failed = items.filter((item) => item.head.error !== undefined);
  if (failed.length > 0) {
    const names = failed.map((item) => item.name).join(", ");
    throw new Error(`Recipes failed on the head: ${names}`);
  }
};

export async function runCompare(
  args: CompareArgs,
  overrides: CompareDeps = {},
): Promise<void> {
  const deps = resolveDeps(overrides);
  const base = await deps.serve(args.base, "base");
  try {
    const head = await deps.serve(args.head, "head");
    try {
      const sides = { base, head };
      assertHeadCaptured(await writeReport(deps, args.recipes, sides));
    } finally {
      deps.closeAll();
      await head.dispose();
    }
  } finally {
    await base.dispose();
  }
}

if (import.meta.main) {
  try {
    const args = parseCompareArgs(process.argv.slice(2));
    if (args.help) {
      console.log(USAGE);
    } else {
      await runCompare(args);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
