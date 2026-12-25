import { describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  formatReport,
  parseCompareArgs,
  runCompare,
  type CompareDeps,
  type RecipeComparison,
} from "./compare";
import type { WebViewPage } from "./webview-page";
import { listRecipeNames } from "./screenshot-recipes";

const labels = { base: "`origin/main`", head: "the working tree" };

const compared = (name: string, diffPixels: number): RecipeComparison => ({
  name,
  base: {},
  head: {},
  diff: { diffPixels, diffRatio: diffPixels / 1000, dimensionMismatch: false },
});

describe("parseCompareArgs", () => {
  it("compares every recipe with the working tree by default", () => {
    expect(parseCompareArgs(["--base=origin/main"])).toEqual({
      help: false,
      base: "origin/main",
      head: undefined,
      recipes: listRecipeNames(),
    });
  });

  it("accepts a head ref and repeated recipes", () => {
    const args = parseCompareArgs([
      "--base",
      "a",
      "--head",
      "b",
      "--recipe",
      "empty-state",
      "--recipe=bom-panel",
    ]);
    expect(args.head).toBe("b");
    expect(args.recipes).toEqual(["empty-state", "bom-panel"]);
  });

  it("rejects a missing base and an unknown recipe", () => {
    expect(() => parseCompareArgs([])).toThrow("--base");
    expect(() => parseCompareArgs(["--base=a", "--recipe=nope"])).toThrow(
      "nope",
    );
  });
});

describe("formatReport", () => {
  it("reports no differences and keeps a verdict line for each recipe", () => {
    const report = formatReport(labels, [compared("a", 0), compared("b", 0)]);
    expect(report).toContain("No differences.");
    expect(report.match(/^Verdict:$/gm)).toHaveLength(2);
    expect(report).toContain(
      "| ![a, base](base/a.png) | ![a, head](head/a.png) |",
    );
  });

  it("puts the recipes that differ first", () => {
    const report = formatReport(labels, [compared("a", 0), compared("b", 5)]);
    expect(report).toContain("1 of 2 recipes differ.");
    expect(report).toContain("5 pixels differ (0.50%).");
    expect(report.indexOf("## b")).toBeLessThan(report.indexOf("## a"));
  });

  it("shows why a side was not captured", () => {
    const report = formatReport(labels, [
      { name: "a", base: { error: "no\n| locator" }, head: {} },
    ]);
    expect(report).toContain("Not captured: no \\| locator");
    expect(report).toContain("![a, head](head/a.png)");
    expect(report).toContain("1 of 1 recipes differ.");
  });
});

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const runWithFakes = async (failingSide?: string) => {
  const outDir = mkdtempSync(join(tmpdir(), "compare-test-"));
  const disposed: string[] = [];
  const deps: CompareDeps = {
    outDir,
    log: () => {},
    closeAll: () => {},
    serve: async (ref, slot) => ({
      label: ref ?? "the working tree",
      served: { url: `http://${slot}.test`, outDir: "", stop: () => {} },
      dispose: async () => {
        disposed.push(slot);
      },
    }),
    createPage: () => {
      let url = "";
      return {
        goto: async (target: string) => {
          url = target;
          if (failingSide && url.includes(failingSide)) {
            throw new Error("navigation failed");
          }
        },
        waitForSelector: async () => {},
        evaluate: async () => {},
        screenshot: async ({ path }: { readonly path: string }) => {
          writeFileSync(path, PIXEL);
        },
        close: () => {},
      } as unknown as WebViewPage;
    },
  };
  const args = parseCompareArgs(["--base=a", "--recipe=empty-state"]);
  const error = await runCompare(args, deps).then(
    () => undefined,
    (reason: Error) => reason.message,
  );
  const report = readFileSync(join(outDir, "report.md"), "utf8");
  rmSync(outDir, { recursive: true });
  return { error, report, disposed };
};

describe("runCompare", () => {
  it("writes the report and disposes both builds", async () => {
    const result = await runWithFakes();
    expect(result.error).toBeUndefined();
    expect(result.report).toContain("No differences.");
    expect(result.disposed).toEqual(["head", "base"]);
  });

  it("keeps the report when a recipe fails on the base", async () => {
    const result = await runWithFakes("base.test");
    expect(result.error).toBeUndefined();
    expect(result.report).toContain("Not captured: navigation failed");
  });

  it("fails when a recipe fails on the head, and still cleans up", async () => {
    const result = await runWithFakes("head.test");
    expect(result.error).toContain("empty-state");
    expect(result.disposed).toEqual(["head", "base"]);
  });
});
