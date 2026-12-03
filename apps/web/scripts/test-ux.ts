import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import type { Page } from "playwright-core";
import { buildAndServeDist } from "./web-server";
import { WebViewPage } from "./webview-page";

const usage = "Usage: bun run test:ux [auto|observe|review]";
type Mode = "auto" | "observe" | "review";

async function runFixture(
  page: WebViewPage | Page,
  url: string,
  mode: Mode,
  artifacts: string,
): Promise<void> {
  await page.goto(url);
  await page.getByTestId("toolbar").waitFor({ timeout: 10_000 });
  const wasDark = (await page.locator("html.dark").count()) === 1;
  const expectedTheme = page.locator(wasDark ? "html:not(.dark)" : "html.dark");

  if (mode !== "auto") console.log("The workspace is ready. Toggle its theme.");
  await page.getByTestId("theme-toggle").click({ timeout: 10_000 });
  // The document element is present before its body becomes visible.
  await expectedTheme.waitFor({ state: "attached", timeout: 10_000 });

  if (mode !== "auto") {
    const path = resolve(artifacts, "checkpoint.png");
    await page.screenshot({ path, fullPage: true });
    console.log(`Theme changed. Screenshot saved to ${path}`);
  }
  if (mode === "review") {
    console.log(`Review the workspace in the browser at ${url}.`);
    const input = createInterface({ input: process.stdin });
    const deadline = setTimeout(() => input.close(), 300_000);
    try {
      console.log(
        "Enter approve to check persistence or reject to end the run.",
      );
      let approved = false;
      for await (const line of input) {
        const decision = line.trim().toLowerCase();
        if (decision === "reject")
          throw new Error("Reviewer rejected the checkpoint.");
        if (decision === "approve") {
          approved = true;
          break;
        }
        console.log("Enter approve or reject.");
      }
      if (!approved) throw new Error("Review ended without a decision.");
    } finally {
      clearTimeout(deadline);
      input.close();
    }
  }

  await page.reload();
  await page.getByTestId("toolbar").waitFor({ timeout: 10_000 });
  await expectedTheme.waitFor({ state: "attached", timeout: 10_000 });
  if (mode !== "auto") {
    const path = resolve(artifacts, "complete.png");
    await page.screenshot({ path, fullPage: true });
    console.log(`Theme persisted after reload. Screenshot saved to ${path}`);
  }
}

async function runHeadedReview(url: string, artifacts: string): Promise<void> {
  const { chromium } = await import("playwright-core");
  const executablePath = process.env.BUN_CHROME_PATH;
  const browser = await chromium.launch({
    headless: false,
    executablePath,
    channel: executablePath ? undefined : "chrome",
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    await context.tracing.start({ screenshots: true, snapshots: true });
    try {
      await runFixture(await context.newPage(), url, "review", artifacts);
    } finally {
      await context.tracing.stop({ path: resolve(artifacts, "trace.zip") });
    }
  } finally {
    await browser.close();
  }
}

async function runCheck(mode: Mode, artifacts: string): Promise<void> {
  const server = await buildAndServeDist();
  try {
    if (mode === "review") {
      await runHeadedReview(server.url, artifacts);
    } else {
      const page = WebViewPage.create();
      try {
        await runFixture(page, server.url, mode, artifacts);
      } finally {
        page.close();
      }
    }
  } finally {
    server.stop();
  }
}

const [mode = "auto", ...rest] = process.argv.slice(2);
if (mode === "--help" && rest.length === 0) {
  console.log(usage);
  process.exit(0);
}
if (
  rest.length ||
  (mode !== "auto" && mode !== "observe" && mode !== "review")
) {
  console.error(usage);
  process.exit(2);
}

const outputDir = resolve(import.meta.dirname, "../.screenshots/ux");
await mkdir(outputDir, { recursive: true });
const artifacts = await mkdtemp(resolve(outputDir, `${mode}-`));
try {
  await runCheck(mode, artifacts);
  await Bun.write(
    resolve(artifacts, "result.json"),
    JSON.stringify({ mode, status: "pass" }),
  );
  console.log(`UX check passed. Results saved to ${artifacts}`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  await Bun.write(
    resolve(artifacts, "result.json"),
    JSON.stringify({ mode, status: "fail", message }),
  );
  console.error(`UX check failed. ${message} Results saved to ${artifacts}`);
  process.exitCode = 1;
}
