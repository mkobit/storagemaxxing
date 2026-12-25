import { describe, expect, it } from "bun:test";
import type { WebViewPage } from "./webview-page";
import { parseScreenshotArgs } from "./screenshot";
import {
  DEFAULT_VIEWPORT,
  listRecipeNames,
  resolveRecipe,
  resolveRecipeViewport,
  withConstraintsPane,
} from "./screenshot-recipes";

function createMockPage(isTabbed = false): {
  readonly page: WebViewPage;
  readonly actions: string[];
} {
  const actions: string[] = [];
  const makeLocator = (label: string) => ({
    isVisible: async () => isTabbed,
    click: async () => {
      actions.push(`click:${label}`);
    },
    fill: async (value: string) => {
      actions.push(`fill:${label}=${value}`);
    },
    selectOption: async (value: string) => {
      actions.push(`select:${label}=${value}`);
    },
  });

  const page = {
    getByTestId: (testId: string) => makeLocator(testId),
    getByRole: (_role: string, options?: { readonly name?: string }) =>
      makeLocator(`role:${options?.name ?? ""}`),
    waitForSelector: async (selector: string) => {
      actions.push(`wait:${selector}`);
      return null;
    },
  } as unknown as WebViewPage;

  return { page, actions };
}

describe("screenshot-recipes", () => {
  it("lists all expected recipes", () => {
    expect(listRecipeNames()).toEqual([
      "empty-state",
      "constraint-row",
      "accessory-constraint",
      "bin-sizes",
      "size-first",
      "size-first-dialog",
      "size-first-shallow",
      "options-mode",
      "bom-panel",
      "mobile-layout",
    ]);
  });

  it("resolves recipe viewport with 1280x800 default and 390x844 for mobile-layout", () => {
    expect(resolveRecipeViewport(resolveRecipe("empty-state"))).toEqual(
      DEFAULT_VIEWPORT,
    );
    expect(resolveRecipeViewport(resolveRecipe("mobile-layout"))).toEqual({
      width: 390,
      height: 844,
    });
  });

  it("throws for an unknown recipe name", () => {
    expect(() => resolveRecipe("does-not-exist")).toThrow(
      'Unknown recipe "does-not-exist"',
    );
  });

  it("opens create-space dialog before filling inputs in space-creating recipes", async () => {
    for (const name of [
      "constraint-row",
      "accessory-constraint",
      "options-mode",
      "bom-panel",
      "mobile-layout",
    ]) {
      const { page, actions } = createMockPage();
      await resolveRecipe(name).run(page);
      expect(actions[0]).toBe("click:create-space-open");
      expect(actions).toContain("click:create-space-submit");
    }
  });

  it("uses the Constraints sub-tab only when the layout is tabbed", async () => {
    for (const [isTabbed, expected] of [
      [true, ["click:tab-constraints", "action", "click:tab-canvas"]],
      [false, ["action"]],
    ] as const) {
      const { page, actions } = createMockPage(isTabbed);
      await withConstraintsPane(page, async () => {
        actions.push("action");
      });
      expect(actions.slice(1)).toEqual([...expected]);
    }
  });

  it("waits for onboarding in empty-state and switches tabs in options-mode and bom-panel", async () => {
    const empty = createMockPage();
    await resolveRecipe("empty-state").run(empty.page);
    expect(empty.actions).toEqual([
      'wait:[data-testid="empty-state-onboarding"]',
    ]);

    const options = createMockPage();
    await resolveRecipe("options-mode").run(options.page);
    expect(options.actions).toContain("click:role:Options");

    const bom = createMockPage();
    await resolveRecipe("bom-panel").run(bom.page);
    expect(bom.actions).toContain("click:role:BOM");
    expect(bom.actions).toContain('wait:[data-testid="bom-panel"]');
  });
});

describe("parseScreenshotArgs", () => {
  it("parses default, --all, --recipe, --url, and positional route", () => {
    expect(parseScreenshotArgs([])).toEqual({
      all: false,
      help: false,
      listRecipes: false,
      recipeName: undefined,
      route: "/",
      targetUrl: undefined,
    });
    expect(
      parseScreenshotArgs(["--all", "--url=http://127.0.0.1:4173"]),
    ).toEqual({
      all: true,
      help: false,
      listRecipes: false,
      recipeName: undefined,
      route: "/",
      targetUrl: "http://127.0.0.1:4173",
    });
    expect(parseScreenshotArgs(["--recipe=empty-state", "spaces/1"])).toEqual({
      all: false,
      help: false,
      listRecipes: false,
      recipeName: "empty-state",
      route: "/spaces/1",
      targetUrl: undefined,
    });
    expect(parseScreenshotArgs(["--recipe", "empty-state"])).toEqual({
      all: false,
      help: false,
      listRecipes: false,
      recipeName: "empty-state",
      route: "/",
      targetUrl: undefined,
    });
  });

  it("parses --help and --list-recipes", () => {
    expect(parseScreenshotArgs(["--help"])).toEqual({
      all: false,
      help: true,
      listRecipes: false,
      recipeName: undefined,
      route: "/",
      targetUrl: undefined,
    });
    expect(parseScreenshotArgs(["--list-recipes"])).toEqual({
      all: false,
      help: false,
      listRecipes: true,
      recipeName: undefined,
      route: "/",
      targetUrl: undefined,
    });
  });

  it("rejects missing --recipe value and combining --all with --recipe", () => {
    expect(() => parseScreenshotArgs(["--recipe"])).toThrow(
      "--recipe requires a recipe name",
    );
    expect(() => parseScreenshotArgs(["--recipe="])).toThrow(
      "--recipe requires a recipe name",
    );
    expect(() =>
      parseScreenshotArgs(["--all", "--recipe=empty-state"]),
    ).toThrow("Cannot combine --all with --recipe");
    expect(() =>
      parseScreenshotArgs(["--all", "--recipe", "empty-state"]),
    ).toThrow("Cannot combine --all with --recipe");
  });
});
