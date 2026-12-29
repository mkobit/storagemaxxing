import { describe, expect, it } from "bun:test";
import type { WebViewPage } from "./webview-page";
import {
  MIN_MAIN_PANE_WIDTH_PX,
  WALKTHROUGH_STEPS,
  buildWalkthroughReport,
  evaluateConfusionFindings,
  parseAuditArgs,
  runCli,
  shouldFailWalkthrough,
  type AuditDependencies,
  type LayoutMetricsSnapshot,
  type WalkthroughReport,
  type WalkthroughStepReport,
  type WalkthroughViewportReport,
} from "./audit-ui";

function makeStep(
  overrides: Partial<WalkthroughStepReport> = {},
): WalkthroughStepReport {
  return {
    step: "01-empty-state",
    screenshot:
      "apps/web/.screenshots/audit/walkthrough/desktop/01-empty-state.png",
    horizontalOverflow: false,
    scrollWidth: 1280,
    innerWidth: 1280,
    consoleErrors: [],
    pageErrors: [],
    axeViolationCount: 0,
    axeViolations: [],
    confusionFindings: [],
    ...overrides,
  };
}

function makeViewport(
  steps: readonly WalkthroughStepReport[],
): WalkthroughViewportReport {
  return {
    viewport: "desktop",
    width: 1280,
    height: 800,
    steps,
  };
}

describe("audit-ui", () => {
  describe("parseAuditArgs", () => {
    it("defaults to single-page audit without targetUrl", () => {
      expect(parseAuditArgs([])).toEqual({
        help: false,
        walkthrough: false,
        targetUrl: undefined,
      });
    });

    it("parses --walkthrough and --url", () => {
      expect(
        parseAuditArgs(["--walkthrough", "--url=http://127.0.0.1:4173/"]),
      ).toEqual({
        help: false,
        walkthrough: true,
        targetUrl: "http://127.0.0.1:4173",
      });
    });

    it("parses --help", () => {
      expect(parseAuditArgs(["--help"])).toEqual({
        help: true,
        walkthrough: false,
        targetUrl: undefined,
      });
    });
  });

  describe("evaluateConfusionFindings", () => {
    it("returns no findings for a healthy layout snapshot", () => {
      const snapshot: LayoutMetricsSnapshot = {
        spaceActive: true,
        mainPaneWidth: 800,
        canvasWidth: 800,
        canvasHeight: 600,
        canvasHasNonZeroPixels: true,
        controls: [
          {
            selector: '[data-testid="tab-layout"]',
            label: "Layout",
            width: 80,
            height: 32,
            scrollWidth: 80,
            clientWidth: 80,
          },
        ],
      };
      expect(evaluateConfusionFindings(snapshot)).toEqual([]);
    });

    it("flags zero-size and clipped controls", () => {
      const snapshot: LayoutMetricsSnapshot = {
        spaceActive: false,
        mainPaneWidth: 800,
        canvasWidth: null,
        canvasHeight: null,
        canvasHasNonZeroPixels: null,
        controls: [
          {
            selector: '[data-testid="zero-btn"]',
            label: "Zero",
            width: 0,
            height: 24,
            scrollWidth: 0,
            clientWidth: 0,
          },
          {
            selector: '[data-testid="clipped-btn"]',
            label: "Clipped",
            width: 40,
            height: 24,
            scrollWidth: 90,
            clientWidth: 40,
          },
        ],
      };
      const findings = evaluateConfusionFindings(snapshot);
      expect(findings.map((f) => f.kind)).toEqual([
        "zero-size-control",
        "clipped-control",
      ]);
    });

    it("flags squished main pane below MIN_MAIN_PANE_WIDTH_PX", () => {
      const snapshot: LayoutMetricsSnapshot = {
        spaceActive: false,
        mainPaneWidth: MIN_MAIN_PANE_WIDTH_PX - 1,
        canvasWidth: null,
        canvasHeight: null,
        canvasHasNonZeroPixels: null,
        controls: [],
      };
      const findings = evaluateConfusionFindings(snapshot);
      expect(findings).toHaveLength(1);
      expect(findings[0]?.kind).toBe("squished-main-pane");
    });

    it("flags blank or missing canvas when a space is active", () => {
      const snapshot: LayoutMetricsSnapshot = {
        spaceActive: true,
        mainPaneWidth: 600,
        canvasWidth: 800,
        canvasHeight: 600,
        canvasHasNonZeroPixels: false,
        controls: [],
      };
      const findings = evaluateConfusionFindings(snapshot);
      expect(findings).toHaveLength(1);
      expect(findings[0]?.kind).toBe("blank-canvas");
    });
  });

  describe("shouldFailWalkthrough and buildWalkthroughReport", () => {
    it("passes when only non-fatal confusionFindings are present", () => {
      const viewports = [
        makeViewport([
          makeStep({
            confusionFindings: [
              { kind: "squished-main-pane", message: "Too narrow" },
            ],
          }),
        ]),
      ];
      expect(shouldFailWalkthrough(viewports)).toBe(false);
      const report = buildWalkthroughReport(
        viewports,
        "2026-01-01T00:00:00.000Z",
      );
      expect(report.summary).toEqual({
        totalSteps: 1,
        totalConsoleErrors: 0,
        totalPageErrors: 0,
        totalAxeViolations: 0,
        totalConfusionFindings: 1,
        passed: true,
      });
    });

    it("fails when consoleErrors, pageErrors, or axeViolationCount are non-zero", () => {
      expect(
        shouldFailWalkthrough([
          makeViewport([makeStep({ consoleErrors: ["boom"] })]),
        ]),
      ).toBe(true);
      expect(
        shouldFailWalkthrough([
          makeViewport([makeStep({ pageErrors: ["uncaught"] })]),
        ]),
      ).toBe(true);
      expect(
        shouldFailWalkthrough([
          makeViewport([makeStep({ axeViolationCount: 2 })]),
        ]),
      ).toBe(true);
    });

    it("defines all 7 walkthrough steps in order", () => {
      expect(WALKTHROUGH_STEPS).toEqual([
        "01-empty-state",
        "02-sample-drawer",
        "03-create-space-dialog",
        "04-created-space",
        "05-added-bin-constraint",
        "06-bom-tab",
        "07-options-tab",
      ]);
    });
  });

  describe("runCli", () => {
    function createMockAuditDeps(axeViolationCount = 0): {
      readonly deps: AuditDependencies;
      readonly written: Map<string, string>;
      readonly screenshots: string[];
      readonly state: { closedBrowser: boolean; stoppedServer: boolean };
    } {
      const written = new Map<string, string>();
      const screenshots: string[] = [];
      const state = { closedBrowser: false, stoppedServer: false };

      const makeLocator = () => ({
        click: async () => {},
        fill: async () => {},
        selectOption: async () => {},
        isVisible: async () => false,
      });

      const mockPage = {
        goto: async () => {},
        waitForSelector: async () => {},
        getByTestId: () => makeLocator(),
        screenshot: async (opts: { readonly path: string }) => {
          screenshots.push(opts.path);
          return Buffer.from("");
        },
        evaluate: async (_fn: unknown, arg?: unknown) => {
          if (typeof arg === "boolean") {
            return {
              spaceActive: arg,
              mainPaneWidth: 800,
              canvasWidth: arg ? 800 : null,
              canvasHeight: arg ? 600 : null,
              canvasHasNonZeroPixels: arg ? true : null,
              controls: [],
            } satisfies LayoutMetricsSnapshot;
          }
          return { scrollWidth: 1280, innerWidth: 1280 };
        },
        close: () => {
          state.closedBrowser = true;
        },
      } as unknown as WebViewPage;

      const deps: AuditDependencies = {
        buildAndServeDist: async () => ({
          url: "http://127.0.0.1:4173",
          outDir: "/tmp/mock-dist",
          stop: () => {
            state.stoppedServer = true;
          },
        }),
        createPage: () => mockPage,
        closeAll: () => {
          state.closedBrowser = true;
        },
        analyzeAxe: async () => ({
          violations: Array.from({ length: axeViolationCount }, (_, idx) => ({
            help: `Violation ${idx}`,
            id: `rule-${idx}`,
            impact: "serious",
            nodes: [{}],
          })),
        }),
        writeFile: async (path, content) => {
          written.set(path, content);
        },
        ensureDir: () => {},
        runTailwindGuardrails: () => ({
          scannedFiles: 1,
          filesWithTailwindUsage: 1,
          totalClassNameOccurrences: 1,
          totalUtilityTokens: 2,
          files: [],
          violations: [],
          passed: true,
        }),
      };

      return { deps, written, screenshots, state };
    }

    it("runs 7-step walkthrough for desktop and mobile and writes walkthrough-report.json", async () => {
      const { deps, written, screenshots, state } = createMockAuditDeps(0);
      await runCli(["--walkthrough"], deps);

      expect(state.closedBrowser).toBe(true);
      expect(state.stoppedServer).toBe(true);
      expect(screenshots).toHaveLength(14);
      const reportEntry = [...written.entries()].find(([k]) =>
        k.endsWith("walkthrough-report.json"),
      );
      expect(reportEntry).toBeDefined();
      const parsed = JSON.parse(reportEntry![1]) as WalkthroughReport;
      expect(parsed.summary.totalSteps).toBe(14);
      expect(parsed.summary.passed).toBe(true);
      expect(parsed.viewports[0]?.steps[0]?.screenshot).toBe(
        "apps/web/.screenshots/audit/walkthrough/desktop/01-empty-state.png",
      );
    });

    // Runs the in-page layout measurement against a real DOM with a fixed pane
    // tree, and returns the squished-pane messages from the report.
    async function squishedFindingsFor(
      paneWidths: ReadonlyArray<{
        readonly testId: string;
        readonly width: number;
        readonly shown: boolean;
      }>,
    ): Promise<readonly string[]> {
      const { deps, written } = createMockAuditDeps(0);
      const page = deps.createPage!({ viewport: { width: 1280, height: 800 } });
      const evaluate = async (
        fn: (arg?: unknown) => unknown,
        arg?: unknown,
      ): Promise<unknown> =>
        typeof arg === "boolean"
          ? fn(arg)
          : { scrollWidth: 1280, innerWidth: 1280 };
      const panes = paneWidths.map(({ testId, width, shown }) => {
        const wrapper = document.createElement("div");
        wrapper.style.display = shown ? "block" : "none";
        const pane = document.createElement("div");
        pane.dataset["testid"] = testId;
        pane.getBoundingClientRect = () =>
          new DOMRect(0, 0, shown ? width : 0, 0);
        wrapper.append(pane);
        return wrapper;
      });
      document.body.replaceChildren(...panes);

      await runCli(["--walkthrough", "--url=http://127.0.0.1:4173"], {
        ...deps,
        createPage: () => ({ ...page, evaluate }) as unknown as WebViewPage,
      });

      // Other test files share this document.
      document.body.replaceChildren();

      const [, content] = [...written.entries()].find(([k]) =>
        k.endsWith("walkthrough-report.json"),
      )!;
      const report = JSON.parse(content) as WalkthroughReport;
      return (report.viewports[0]?.steps[0]?.confusionFindings ?? [])
        .filter((f) => f.kind === "squished-main-pane")
        .map((f) => f.message);
    }

    it("measures the shown pane, not a hidden pane that stays mounted", async () => {
      expect(
        await squishedFindingsFor([
          { testId: "layout-viewport", width: 800, shown: false },
          { testId: "bom-panel", width: 800, shown: true },
        ]),
      ).toEqual([]);
    });

    it("flags a shown pane that is squished", async () => {
      expect(
        await squishedFindingsFor([
          { testId: "layout-viewport", width: 800, shown: false },
          { testId: "bom-panel", width: 50, shown: true },
        ]),
      ).toEqual(["Main pane width 50px is below 200px"]);
    });

    it("flags a 0 px pane when each mounted pane is hidden", async () => {
      expect(
        await squishedFindingsFor([
          { testId: "layout-viewport", width: 800, shown: false },
        ]),
      ).toEqual(["Main pane width 0px is below 200px"]);
    });

    it("exits early without launching browser when --help is passed", async () => {
      const { deps, written, screenshots, state } = createMockAuditDeps(0);
      await runCli(["--help"], deps);

      expect(state.closedBrowser).toBe(false);
      expect(state.stoppedServer).toBe(false);
      expect(screenshots).toHaveLength(0);
      expect(written.size).toBe(0);
    });

    it("sets process.exitCode = 1 when walkthrough records axe violations", async () => {
      const prevExitCode = process.exitCode;
      const { deps } = createMockAuditDeps(1);
      try {
        await runCli(["--walkthrough", "--url=http://127.0.0.1:4173"], deps);
        expect(process.exitCode).toBe(1);
      } finally {
        process.exitCode = prevExitCode ?? 0;
      }
    });

    it("runs single-page audit when --walkthrough is omitted", async () => {
      const { deps, written, screenshots, state } = createMockAuditDeps(0);
      await runCli(["--url=http://127.0.0.1:4173"], deps);

      expect(state.closedBrowser).toBe(true);
      expect(state.stoppedServer).toBe(false);
      expect(screenshots).toHaveLength(2);
      const reportEntry = [...written.entries()].find(([k]) =>
        k.endsWith("report.json"),
      );
      expect(reportEntry).toBeDefined();
    });

    it("sets process.exitCode = 1 and skips browser launch when Tailwind guardrails fail", async () => {
      const prevExitCode = process.exitCode;
      const { deps, screenshots, written } = createMockAuditDeps(0);
      try {
        await runCli(["--url=http://127.0.0.1:4173"], {
          ...deps,
          runTailwindGuardrails: () => ({
            scannedFiles: 1,
            filesWithTailwindUsage: 1,
            totalClassNameOccurrences: 1,
            totalUtilityTokens: 1,
            files: [],
            violations: [
              {
                file: "src/ui/Bad.tsx",
                line: 4,
                kind: "raw-palette-color",
                token: "bg-blue-500",
                message: "disallowed",
              },
            ],
            passed: false,
          }),
        });
        expect(process.exitCode).toBe(1);
        expect(screenshots).toHaveLength(0);
        expect(written.size).toBe(0);
      } finally {
        process.exitCode = prevExitCode ?? 0;
      }
    });
  });
});
