import AxeBuilder from "@axe-core/playwright";
import {
  chromium,
  type Browser,
  type ConsoleMessage,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fillAndSubmitCreateSpace } from "./screenshot-recipes";
import { buildAndServeDist, parseUrlArg, type ServedDist } from "./web-server";

const WEB_ROOT = resolve(import.meta.dirname, "..");
const OUT_DIR = resolve(WEB_ROOT, ".screenshots/audit");
const WALKTHROUGH_OUT_DIR = resolve(OUT_DIR, "walkthrough");
const PAGE_TIMEOUT_MS = 15_000;
const OVERALL_TIMEOUT_MS = 180_000;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
export const MIN_MAIN_PANE_WIDTH_PX = 200;

export const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
] as const;

export type ViewportName = (typeof VIEWPORTS)[number]["name"];

const AUDIT_USAGE = [
  "Usage: bun run --cwd apps/web audit:ui [options]",
  "",
  "Options:",
  "  --walkthrough    Run the 7-step interactive walkthrough across desktop and mobile",
  "  --url <url>      Target a running server instead of building dist (or --url=<url>)",
  "  --help           Show this help message and exit",
].join("\n");

export type AuditCliArgs = {
  readonly help: boolean;
  readonly walkthrough: boolean;
  readonly targetUrl: string | undefined;
};

export type AxeViolationSummary = {
  readonly help: string;
  readonly id: string;
  readonly impact: string;
  readonly nodeCount: number;
};

export type ViewportReport = {
  readonly axeViolationCount: number;
  readonly axeViolations: readonly AxeViolationSummary[];
  readonly consoleErrors: readonly string[];
  readonly height: number;
  readonly horizontalOverflow: boolean;
  readonly innerWidth: number;
  readonly pageErrors: readonly string[];
  readonly screenshot: string;
  readonly scrollWidth: number;
  readonly viewport: ViewportName;
  readonly width: number;
};

export type AuditReport = {
  readonly generatedAt: string;
  readonly viewports: readonly ViewportReport[];
};

export type ConfusionFindingKind =
  | "zero-size-control"
  | "clipped-control"
  | "squished-main-pane"
  | "blank-canvas";

export type ConfusionFinding = {
  readonly kind: ConfusionFindingKind;
  readonly message: string;
  readonly selector?: string;
};

export type ControlMetrics = {
  readonly selector: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly scrollWidth: number;
  readonly clientWidth: number;
};

export type LayoutMetricsSnapshot = {
  readonly spaceActive: boolean;
  readonly mainPaneWidth: number | null;
  readonly canvasWidth: number | null;
  readonly canvasHeight: number | null;
  readonly canvasHasNonZeroPixels: boolean | null;
  readonly controls: readonly ControlMetrics[];
};

export const WALKTHROUGH_STEPS = [
  "01-empty-state",
  "02-sample-drawer",
  "03-create-space-dialog",
  "04-created-space",
  "05-added-bin-constraint",
  "06-bom-tab",
  "07-options-tab",
] as const;

export type WalkthroughStepName = (typeof WALKTHROUGH_STEPS)[number];

export type WalkthroughStepReport = {
  readonly step: WalkthroughStepName;
  readonly screenshot: string;
  readonly horizontalOverflow: boolean;
  readonly scrollWidth: number;
  readonly innerWidth: number;
  readonly consoleErrors: readonly string[];
  readonly pageErrors: readonly string[];
  readonly axeViolationCount: number;
  readonly axeViolations: readonly AxeViolationSummary[];
  readonly confusionFindings: readonly ConfusionFinding[];
};

export type WalkthroughViewportReport = {
  readonly viewport: ViewportName;
  readonly width: number;
  readonly height: number;
  readonly steps: readonly WalkthroughStepReport[];
};

export type WalkthroughReport = {
  readonly generatedAt: string;
  readonly viewports: readonly WalkthroughViewportReport[];
  readonly summary: {
    readonly totalSteps: number;
    readonly totalConsoleErrors: number;
    readonly totalPageErrors: number;
    readonly totalAxeViolations: number;
    readonly totalConfusionFindings: number;
    readonly passed: boolean;
  };
};

export type AxeAnalyzeResult = {
  readonly violations: ReadonlyArray<{
    readonly help: string;
    readonly id: string;
    readonly impact?: string | null;
    readonly nodes: ReadonlyArray<unknown>;
  }>;
};

export type AuditDependencies = {
  readonly buildAndServeDist?: typeof buildAndServeDist;
  readonly launchBrowser?: () => Promise<Browser>;
  readonly analyzeAxe?: (page: Page) => Promise<AxeAnalyzeResult>;
  readonly writeFile?: (path: string, content: string) => Promise<unknown>;
  readonly ensureDir?: (path: string) => void;
};

const defaultAnalyzeAxe = (page: Page): Promise<AxeAnalyzeResult> =>
  new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

const defaultDeps: Required<AuditDependencies> = {
  buildAndServeDist,
  launchBrowser: () => chromium.launch(),
  analyzeAxe: defaultAnalyzeAxe,
  writeFile: (path, content) => Bun.write(path, content),
  ensureDir: (path) => {
    mkdirSync(path, { recursive: true });
  },
};
export function parseAuditArgs(args: readonly string[]): AuditCliArgs {
  const help = args.includes("--help") || args.includes("-h");
  if (help) {
    return {
      help: true,
      walkthrough: false,
      targetUrl: undefined,
    };
  }
  return {
    help: false,
    walkthrough: args.includes("--walkthrough"),
    targetUrl: parseUrlArg(args),
  };
}

/**
 * Evaluates a DOM layout metrics snapshot for non-fatal UX confusion findings.
 */
export function evaluateConfusionFindings(
  snapshot: LayoutMetricsSnapshot,
): readonly ConfusionFinding[] {
  const controlFindings: readonly ConfusionFinding[] =
    snapshot.controls.flatMap((control): readonly ConfusionFinding[] => {
      if (control.width <= 0 || control.height <= 0) {
        return [
          {
            kind: "zero-size-control",
            selector: control.selector,
            message: `Visible control "${control.label}" has zero dimension (${control.width}x${control.height})`,
          },
        ];
      }
      if (
        control.clientWidth > 0 &&
        control.scrollWidth > control.clientWidth + 1
      ) {
        return [
          {
            kind: "clipped-control",
            selector: control.selector,
            message: `Control "${control.label}" is horizontally clipped (scrollWidth=${control.scrollWidth} > clientWidth=${control.clientWidth})`,
          },
        ];
      }
      return [];
    });

  const mainPaneFindings: readonly ConfusionFinding[] =
    snapshot.mainPaneWidth !== null &&
    snapshot.mainPaneWidth < MIN_MAIN_PANE_WIDTH_PX
      ? [
          {
            kind: "squished-main-pane",
            message: `Main pane width ${snapshot.mainPaneWidth}px is below ${MIN_MAIN_PANE_WIDTH_PX}px`,
          },
        ]
      : [];

  const blankCanvasFindings: readonly ConfusionFinding[] =
    snapshot.spaceActive &&
    (snapshot.canvasWidth === null ||
      snapshot.canvasHeight === null ||
      snapshot.canvasWidth <= 0 ||
      snapshot.canvasHeight <= 0 ||
      snapshot.canvasHasNonZeroPixels === false)
      ? [
          {
            kind: "blank-canvas",
            message:
              "Active space layout canvas is missing, zero-sized, or blank",
          },
        ]
      : [];

  return [...controlFindings, ...mainPaneFindings, ...blankCanvasFindings];
}

/**
 * Returns `true` when any walkthrough step recorded console errors, page errors,
 * or accessibility violations. Non-fatal confusion findings do not fail the run.
 */
export function shouldFailWalkthrough(
  viewports: readonly WalkthroughViewportReport[],
): boolean {
  return viewports.some((vp) =>
    vp.steps.some(
      (step) =>
        step.consoleErrors.length > 0 ||
        step.pageErrors.length > 0 ||
        step.axeViolationCount > 0,
    ),
  );
}

/**
 * Builds the serialized walkthrough report with aggregated error and finding counts.
 */
export function buildWalkthroughReport(
  viewports: readonly WalkthroughViewportReport[],
  generatedAt: string = new Date().toISOString(),
): WalkthroughReport {
  const allSteps = viewports.flatMap((vp) => vp.steps);
  const totalConsoleErrors = allSteps.reduce(
    (sum, s) => sum + s.consoleErrors.length,
    0,
  );
  const totalPageErrors = allSteps.reduce(
    (sum, s) => sum + s.pageErrors.length,
    0,
  );
  const totalAxeViolations = allSteps.reduce(
    (sum, s) => sum + s.axeViolationCount,
    0,
  );
  const totalConfusionFindings = allSteps.reduce(
    (sum, s) => sum + s.confusionFindings.length,
    0,
  );

  return {
    generatedAt,
    viewports,
    summary: {
      totalSteps: allSteps.length,
      totalConsoleErrors,
      totalPageErrors,
      totalAxeViolations,
      totalConfusionFindings,
      passed:
        totalConsoleErrors === 0 &&
        totalPageErrors === 0 &&
        totalAxeViolations === 0,
    },
  };
}

async function collectLayoutMetricsSnapshot(
  page: Page,
  expectActiveCanvas: boolean,
): Promise<LayoutMetricsSnapshot> {
  return page.evaluate((spaceActive) => {
    const mainPaneEl = [
      document.querySelector('[data-testid="layout-viewport"]'),
      document.querySelector('[data-testid="bom-panel"]'),
      document.querySelector('[data-testid="options-panel"]'),
    ].find((el) => el instanceof HTMLElement && el.closest(".hidden") === null);
    const mainPaneWidth = mainPaneEl
      ? Math.round(mainPaneEl.getBoundingClientRect().width)
      : null;

    const canvasEl = document.querySelector("canvas");
    let canvasWidth: number | null = null;
    let canvasHeight: number | null = null;
    let canvasHasNonZeroPixels: boolean | null = null;

    if (canvasEl instanceof HTMLCanvasElement) {
      const rect = canvasEl.getBoundingClientRect();
      canvasWidth = Math.round(rect.width);
      canvasHeight = Math.round(rect.height);
      const ctx = canvasEl.getContext("2d");
      if (ctx && canvasEl.width > 0 && canvasEl.height > 0) {
        const data = ctx.getImageData(
          0,
          0,
          canvasEl.width,
          canvasEl.height,
        ).data;
        let hasPixel = false;
        for (let i = 3; i < data.length; i += 64) {
          if (data[i] > 0) {
            hasPixel = true;
            break;
          }
        }
        canvasHasNonZeroPixels = hasPixel;
      }
    }

    const controls: ControlMetrics[] = [];
    const candidates = document.querySelectorAll(
      'button, input:not([type="hidden"]), select, a[href]',
    );
    for (const el of candidates) {
      if (!(el instanceof HTMLElement)) continue;
      const style = window.getComputedStyle(el);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        el.closest(".hidden") !== null ||
        !el.checkVisibility() ||
        el.closest("details:not([open])") !== null
      ) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      const testId = el.getAttribute("data-testid");
      const selector = testId
        ? `[data-testid="${testId}"]`
        : el.tagName.toLowerCase();
      const label =
        el.getAttribute("aria-label") ??
        el.textContent?.trim().slice(0, 40) ??
        selector;
      controls.push({
        selector,
        label: label || selector,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      });
    }

    return {
      spaceActive,
      mainPaneWidth,
      canvasWidth,
      canvasHeight,
      canvasHasNonZeroPixels,
      controls,
    };
  }, expectActiveCanvas);
}

async function waitForRenderSettle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolveRaf) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolveRaf());
      });
    });
  });
}

async function captureWalkthroughStep(
  page: Page,
  viewportName: ViewportName,
  step: WalkthroughStepName,
  expectActiveCanvas: boolean,
  consoleErrors: readonly string[],
  pageErrors: readonly string[],
  deps: Required<AuditDependencies>,
): Promise<WalkthroughStepReport> {
  await waitForRenderSettle(page);

  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));

  const stepDir = resolve(WALKTHROUGH_OUT_DIR, viewportName);
  deps.ensureDir(stepDir);
  const screenshotPath = resolve(stepDir, `${step}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });

  const axeResults = await deps.analyzeAxe(page);

  const snapshot = await collectLayoutMetricsSnapshot(page, expectActiveCanvas);
  const confusionFindings = evaluateConfusionFindings(snapshot);

  return {
    step,
    screenshot: `apps/web/.screenshots/audit/walkthrough/${viewportName}/${step}.png`,
    horizontalOverflow: scrollWidth > innerWidth,
    scrollWidth,
    innerWidth,
    consoleErrors: [...consoleErrors],
    pageErrors: [...pageErrors],
    axeViolationCount: axeResults.violations.length,
    axeViolations: axeResults.violations.map((v) => ({
      help: v.help,
      id: v.id,
      impact: v.impact ?? "unknown",
      nodeCount: v.nodes.length,
    })),
    confusionFindings,
  };
}

async function runWalkthroughForViewport(
  browser: Browser,
  baseUrl: string,
  vp: (typeof VIEWPORTS)[number],
  deps: Required<AuditDependencies>,
): Promise<WalkthroughViewportReport> {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
  });
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  const onConsole = (msg: ConsoleMessage): void => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  };
  const onPageError = (err: Error): void => {
    pageErrors.push(err.message);
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);

  try {
    const steps: WalkthroughStepReport[] = [];
    const runStep = async (
      step: WalkthroughStepName,
      expectActiveCanvas: boolean,
      action: () => Promise<void>,
    ): Promise<void> => {
      consoleErrors.length = 0;
      pageErrors.length = 0;
      await action();
      steps.push(
        await captureWalkthroughStep(
          page,
          vp.name,
          step,
          expectActiveCanvas,
          consoleErrors,
          pageErrors,
          deps,
        ),
      );
    };

    await runStep("01-empty-state", false, async () => {
      await page.goto(baseUrl, {
        waitUntil: "domcontentloaded",
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="toolbar"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="empty-state-onboarding"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    await runStep("02-sample-drawer", true, async () => {
      await page.getByTestId("empty-state-try-sample").click();
      await page.waitForSelector('[data-testid="layout-validity-badge"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    await runStep("03-create-space-dialog", false, async () => {
      await page.getByTestId("create-space-open").click();
      await page.waitForSelector('[data-testid="create-space-dialog"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    await runStep("04-created-space", true, async () => {
      await fillAndSubmitCreateSpace(page, {
        name: "Walkthrough space",
        system: "schaller",
        columns: "24",
        rows: "24",
        depth: "3",
      });
      await page.waitForSelector('[data-testid="create-space-dialog"]', {
        state: "detached",
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="add-bin-schaller-1x1x2"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="layout-validity-badge"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    await runStep("05-added-bin-constraint", true, async () => {
      await page.getByTestId("add-bin-schaller-1x1x2").click();
      await page.waitForSelector(
        '[data-testid="constraint-row-schaller-1x1x2"]',
        { timeout: PAGE_TIMEOUT_MS },
      );
    });

    await runStep("06-bom-tab", false, async () => {
      await page.getByTestId("tab-bom").click();
      await page.waitForSelector('[data-testid="bom-panel"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="bom-row-schaller-1x1x2"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    await runStep("07-options-tab", false, async () => {
      await page.getByTestId("tab-options").click();
      await page.waitForSelector('[data-testid="strategy-card-schaller"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
    });

    return {
      viewport: vp.name,
      width: vp.width,
      height: vp.height,
      steps,
    };
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    await context.close();
  }
}

async function runSinglePageAudit(
  browser: Browser,
  baseUrl: string,
  deps: Required<AuditDependencies>,
): Promise<void> {
  deps.ensureDir(OUT_DIR);
  const viewports: ViewportReport[] = [];

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    const onConsole = (msg: ConsoleMessage): void => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    };
    const onPageError = (err: Error): void => {
      pageErrors.push(err.message);
    };

    page.on("console", onConsole);
    page.on("pageerror", onPageError);

    try {
      await page.goto(baseUrl, {
        waitUntil: "domcontentloaded",
        timeout: PAGE_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-testid="toolbar"]', {
        timeout: PAGE_TIMEOUT_MS,
      });
      await waitForRenderSettle(page);

      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));

      const screenshotPath = resolve(OUT_DIR, `${vp.name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: true });

      const axeResults = await deps.analyzeAxe(page);

      viewports.push({
        axeViolationCount: axeResults.violations.length,
        axeViolations: axeResults.violations.map((v) => ({
          help: v.help,
          id: v.id,
          impact: v.impact ?? "unknown",
          nodeCount: v.nodes.length,
        })),
        consoleErrors,
        height: vp.height,
        horizontalOverflow: scrollWidth > innerWidth,
        innerWidth,
        pageErrors,
        screenshot: `apps/web/.screenshots/audit/${vp.name}.png`,
        scrollWidth,
        viewport: vp.name,
        width: vp.width,
      });
    } finally {
      page.off("console", onConsole);
      page.off("pageerror", onPageError);
      await context.close();
    }
  }

  const report: AuditReport = {
    generatedAt: new Date().toISOString(),
    viewports,
  };

  const reportPath = resolve(OUT_DIR, "report.json");
  await deps.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  console.log(
    "Audit report written to apps/web/.screenshots/audit/report.json",
  );
  for (const vp of viewports) {
    console.log(
      `  ${vp.viewport} (${vp.width}x${vp.height}): overflow=${vp.horizontalOverflow}, consoleErrors=${vp.consoleErrors.length}, pageErrors=${vp.pageErrors.length}, axeViolations=${vp.axeViolationCount}`,
    );
  }
}

async function runWalkthroughAudit(
  browser: Browser,
  baseUrl: string,
  deps: Required<AuditDependencies>,
): Promise<boolean> {
  deps.ensureDir(WALKTHROUGH_OUT_DIR);
  const viewports: WalkthroughViewportReport[] = [];

  for (const vp of VIEWPORTS) {
    viewports.push(await runWalkthroughForViewport(browser, baseUrl, vp, deps));
  }

  const report = buildWalkthroughReport(viewports);
  const reportPath = resolve(WALKTHROUGH_OUT_DIR, "walkthrough-report.json");
  await deps.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  console.log(
    "Walkthrough report written to apps/web/.screenshots/audit/walkthrough/walkthrough-report.json",
  );
  for (const vp of viewports) {
    console.log(`  ${vp.viewport} (${vp.width}x${vp.height}):`);
    for (const step of vp.steps) {
      console.log(
        `    ${step.step}: overflow=${step.horizontalOverflow}, consoleErrors=${step.consoleErrors.length}, pageErrors=${step.pageErrors.length}, axeViolations=${step.axeViolationCount}, confusionFindings=${step.confusionFindings.length}`,
      );
    }
  }

  return shouldFailWalkthrough(viewports);
}

/**
 * CLI entrypoint for `audit-ui.ts`.
 */
export async function runCli(
  args: readonly string[],
  overrides: AuditDependencies = {},
): Promise<void> {
  const deps: Required<AuditDependencies> = { ...defaultDeps, ...overrides };
  const parsed = parseAuditArgs(args);

  if (parsed.help) {
    console.log(AUDIT_USAGE);
    return;
  }

  const controller = new AbortController();
  let served: ServedDist | undefined;
  let browser: Browser | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error(
        `UI audit timed out after ${OVERALL_TIMEOUT_MS}ms`,
      );
      controller.abort(error);
      reject(error);
    }, OVERALL_TIMEOUT_MS);
  });

  const execute = async (): Promise<void> => {
    served = parsed.targetUrl
      ? undefined
      : await deps.buildAndServeDist({
          webRoot: WEB_ROOT,
          signal: controller.signal,
        });
    const baseUrl = parsed.targetUrl ?? served?.url ?? "";

    browser = await deps.launchBrowser();

    if (parsed.walkthrough) {
      const failed = await runWalkthroughAudit(browser, baseUrl, deps);
      if (failed) {
        process.exitCode = 1;
      }
      return;
    }

    await runSinglePageAudit(browser, baseUrl, deps);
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
