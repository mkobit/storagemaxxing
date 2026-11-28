import AxeBuilder from "@axe-core/playwright";
import { chromium, type ConsoleMessage } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { buildAndServeDist, parseUrlArg, type ServedDist } from "./web-server";

const WEB_ROOT = resolve(import.meta.dirname, "..");
const OUT_DIR = resolve(WEB_ROOT, ".screenshots/audit");
const PAGE_TIMEOUT_MS = 15_000;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
] as const;

type AxeViolationSummary = {
  readonly help: string;
  readonly id: string;
  readonly impact: string;
  readonly nodeCount: number;
};

type ViewportReport = {
  readonly axeViolationCount: number;
  readonly axeViolations: readonly AxeViolationSummary[];
  readonly consoleErrors: readonly string[];
  readonly height: number;
  readonly horizontalOverflow: boolean;
  readonly innerWidth: number;
  readonly pageErrors: readonly string[];
  readonly screenshot: string;
  readonly scrollWidth: number;
  readonly viewport: (typeof VIEWPORTS)[number]["name"];
  readonly width: number;
};

type AuditReport = {
  readonly generatedAt: string;
  readonly viewports: readonly ViewportReport[];
};

const targetUrl = parseUrlArg(process.argv.slice(2));
const served: ServedDist | undefined = targetUrl
  ? undefined
  : await buildAndServeDist({ webRoot: WEB_ROOT });
const baseUrl = targetUrl ?? served?.url ?? "";

mkdirSync(OUT_DIR, { recursive: true });

try {
  const browser = await chromium.launch();
  const viewports: ViewportReport[] = [];

  try {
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
        await page.evaluate(() => document.fonts.ready);

        const { scrollWidth, innerWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        const screenshotPath = resolve(OUT_DIR, `${vp.name}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true });

        const axeResults = await new AxeBuilder({ page })
          .withTags(WCAG_TAGS)
          .analyze();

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
          screenshot: `.screenshots/audit/${vp.name}.png`,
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
  } finally {
    await browser.close();
  }

  const report: AuditReport = {
    generatedAt: new Date().toISOString(),
    viewports,
  };

  const reportPath = resolve(OUT_DIR, "report.json");
  await Bun.write(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  console.log(`Audit report written to .screenshots/audit/report.json`);
  for (const vp of viewports) {
    console.log(
      `  ${vp.viewport} (${vp.width}x${vp.height}): overflow=${vp.horizontalOverflow}, consoleErrors=${vp.consoleErrors.length}, pageErrors=${vp.pageErrors.length}, axeViolations=${vp.axeViolationCount}`,
    );
  }
} finally {
  served?.stop();
}
