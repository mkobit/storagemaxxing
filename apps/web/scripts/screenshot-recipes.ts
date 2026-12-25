import type { WebViewPage } from "./webview-page";

export type ViewportSize = {
  readonly width: number;
  readonly height: number;
};

export type ScreenshotRecipe = {
  readonly viewport?: ViewportSize;
  readonly run: (page: WebViewPage) => Promise<void>;
};

export type CreateSpaceOptions = {
  readonly name: string;
  readonly system: "schaller" | "gridfinity" | "akromils" | "opengrid";
  readonly columns: string;
  readonly rows: string;
  readonly depth: string;
};

export const DEFAULT_VIEWPORT: ViewportSize = { width: 1280, height: 800 };

export const fillAndSubmitCreateSpace = async (
  page: WebViewPage,
  options: CreateSpaceOptions,
): Promise<void> => {
  await page.getByTestId("create-space-name").fill(options.name);
  await page.getByTestId("create-space-system").selectOption(options.system);
  await page.getByTestId("create-space-columns").fill(options.columns);
  await page.getByTestId("create-space-rows").fill(options.rows);
  await page.getByTestId("create-space-depth").fill(options.depth);
  await page.getByTestId("create-space-submit").click();
};

// Below the mobile breakpoint the bin list is behind the Constraints sub-tab.
// The callback runs there, then the canvas is shown again.
export const withConstraintsPane = async (
  page: WebViewPage,
  action: () => Promise<void>,
): Promise<void> => {
  await page.waitForSelector('[data-testid="layout-validity-badge"]');
  const isTabbed = await page.getByTestId("tab-constraints").isVisible();
  if (isTabbed) {
    await page.getByTestId("tab-constraints").click();
  }
  await action();
  if (isTabbed) {
    await page.getByTestId("tab-canvas").click();
  }
};

const createSpace = async (
  page: WebViewPage,
  options: CreateSpaceOptions,
): Promise<void> => {
  await page.getByTestId("create-space-open").click();
  await fillAndSubmitCreateSpace(page, options);
};

const createGoldenPathSpace = async (page: WebViewPage): Promise<void> => {
  await createSpace(page, {
    name: "Screenshot recipe space",
    system: "schaller",
    columns: "24",
    rows: "24",
    depth: "3",
  });
};

const SCREENSHOT_RECIPES: Readonly<Record<string, ScreenshotRecipe>> = {
  "empty-state": {
    run: async (page) => {
      await page.waitForSelector('[data-testid="empty-state-onboarding"]');
    },
  },
  "constraint-row": {
    run: async (page) => {
      await createGoldenPathSpace(page);
      await page.getByTestId("add-bin-schaller-1x1x2").click();
      await page.waitForSelector(
        '[data-testid="constraint-row-schaller-1x1x2"]',
      );
    },
  },
  "accessory-constraint": {
    run: async (page) => {
      await createSpace(page, {
        name: "Accessory recipe space",
        system: "gridfinity",
        columns: "6",
        rows: "6",
        depth: "2",
      });
      await page.getByTestId("add-bin-gridfinity-1x1x1").click();
      await page.getByTestId("add-accessory-gridfinity-hook-1x1").click();
      await page.waitForSelector(
        '[data-testid="constraint-row-gridfinity-hook-1x1"]',
      );
    },
  },
  "bin-sizes": {
    run: async (page) => {
      await createSpace(page, {
        name: "Bin sizes",
        system: "gridfinity",
        columns: "14",
        rows: "10",
        depth: "2",
      });
      // Limit the large bin, so that automatic fill adds the small one.
      await page.getByTestId("add-bin-gridfinity-2x2x1").click();
      await page.getByTestId("min-input").fill("4");
      await page.getByTestId("max-input").fill("4");
      await page.getByTestId("add-bin-gridfinity-1x1x1").click();
      await page.waitForSelector(
        '[data-testid="constraint-row-gridfinity-1x1x1"]',
      );
    },
  },
  "size-first": {
    run: async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-preset-ikea-storklinta").click();
      await page.getByTestId("create-space-submit").click();
      await page.waitForSelector('[data-testid="strategy-card-opengrid"]');
    },
  },
  "size-first-dialog": {
    run: async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-preset-ikea-storklinta").click();
    },
  },
  "size-first-shallow": {
    run: async (page) => {
      await page.getByTestId("create-space-open").click();
      await page.getByTestId("create-space-name").fill("Shallow drawer");
      await page.getByTestId("create-space-columns").fill("24");
      await page.getByTestId("create-space-rows").fill("15 3/4");
      await page.getByTestId("create-space-depth").fill("2");
      await page.getByTestId("create-space-submit").click();
      await page.waitForSelector('[data-testid="strategy-card-opengrid"]');
    },
  },
  "options-mode": {
    run: async (page) => {
      await createGoldenPathSpace(page);
      await page.getByRole("tab", { name: "Options", exact: true }).click();
      await page.waitForSelector('[data-testid="strategy-card-schaller"]');
    },
  },
  "bom-panel": {
    run: async (page) => {
      await createGoldenPathSpace(page);
      await page.getByTestId("add-bin-schaller-1x1x2").click();
      await page.waitForSelector(
        '[data-testid="constraint-row-schaller-1x1x2"]',
      );
      await page.getByRole("tab", { name: "BOM", exact: true }).click();
      await page.waitForSelector('[data-testid="bom-panel"]');
      await page.waitForSelector('[data-testid="bom-row-schaller-1x1x2"]');
    },
  },
  "mobile-layout": {
    viewport: { width: 390, height: 844 },
    run: async (page) => {
      await createGoldenPathSpace(page);
      await withConstraintsPane(page, async () => {
        await page.getByTestId("add-bin-schaller-1x1x2").click();
        await page.waitForSelector(
          '[data-testid="constraint-row-schaller-1x1x2"]',
        );
      });
    },
  },
};

export function listRecipeNames(): readonly string[] {
  return Object.keys(SCREENSHOT_RECIPES);
}

export function resolveRecipe(name: string): ScreenshotRecipe {
  if (!(name in SCREENSHOT_RECIPES)) {
    throw new Error(
      `Unknown recipe "${name}". Available: ${listRecipeNames().join(", ")}`,
    );
  }
  return SCREENSHOT_RECIPES[name];
}

export function resolveRecipeViewport(recipe?: ScreenshotRecipe): ViewportSize {
  return recipe?.viewport ?? DEFAULT_VIEWPORT;
}
