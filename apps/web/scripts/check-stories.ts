import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { closeAllWebViews, WebViewPage } from "./webview-page";

const THEMES = ["light", "dark"] as const;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BUILD_TIMEOUT_MS = 120_000;
const STORY_TIMEOUT_MS = 10_000;
const DEFAULT_CONCURRENCY = process.env.CI
  ? 1
  : Math.max(1, Math.min(4, availableParallelism()));
const CONCURRENCY = Math.max(
  1,
  Number(process.env.CHECK_STORIES_CONCURRENCY ?? DEFAULT_CONCURRENCY),
);

const WEB_ROOT = resolve(import.meta.dirname, "..");

type StoryIndexEntry = {
  readonly id: string;
  readonly type: string;
};

type StoryIndex = {
  readonly entries: Readonly<Record<string, StoryIndexEntry>>;
};

type ConsoleError = {
  readonly storyId: string;
  readonly theme: (typeof THEMES)[number];
  readonly message: string;
};

type A11yViolation = {
  readonly storyId: string;
  readonly theme: (typeof THEMES)[number];
  readonly rule: string;
  readonly impact: string;
  readonly help: string;
  readonly nodeCount: number;
};

type StoryCheckTask = {
  readonly storyId: string;
  readonly theme: (typeof THEMES)[number];
};

type StoryCheckResult = {
  readonly consoleErrors: readonly ConsoleError[];
  readonly a11yViolations: readonly A11yViolation[];
};

async function buildStaticStorybook(): Promise<string> {
  const configuredDir = process.env.STORYBOOK_STATIC_DIR;
  if (configuredDir) {
    return resolve(process.cwd(), configuredDir);
  }

  const outDir = resolve(WEB_ROOT, "storybook-static");
  const proc = Bun.spawn(["bunx", "storybook", "build", "--quiet"], {
    cwd: WEB_ROOT,
    stdout: "inherit",
    stderr: "inherit",
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill("SIGKILL");
  }, BUILD_TIMEOUT_MS);

  try {
    const exitCode = await proc.exited;
    if (timedOut) {
      throw new Error(`Storybook build timed out after ${BUILD_TIMEOUT_MS}ms`);
    }
    if (exitCode !== 0) {
      throw new Error(`Storybook build failed with exit code ${exitCode}`);
    }
  } finally {
    clearTimeout(timer);
  }

  return outDir;
}

function startStaticServer(staticDir: string) {
  const resolvedRoot = resolve(staticDir);

  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);

      const rel =
        url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
      const filePath = resolve(resolvedRoot, `.${rel}`);
      if (
        !filePath.startsWith(`${resolvedRoot}/`) &&
        filePath !== resolvedRoot
      ) {
        return new Response("Forbidden", { status: 403 });
      }

      const file = Bun.file(filePath);
      if (!(await file.exists())) {
        return new Response("Not found", { status: 404 });
      }

      const headers: Record<string, string> = rel.startsWith("/assets/")
        ? { "cache-control": "public, max-age=3600, immutable" }
        : {};
      return new Response(file, { headers });
    },
  });
}

async function fetchStoryIds(staticDir: string): Promise<readonly string[]> {
  const indexFile = Bun.file(resolve(staticDir, "index.json"));
  const index = (await indexFile.json()) as StoryIndex;
  return Object.values(index.entries)
    .filter((entry) => entry.type === "story")
    .map((entry) => entry.id);
}

async function waitForStoryRenderPhase(
  page: WebViewPage,
  timeoutMs: number,
): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const phase = await page.evaluate<string | null>(() => {
      const root = document.getElementById("storybook-root");
      if (!root || root.childElementCount === 0) return null;
      const preview = (
        window as unknown as {
          __STORYBOOK_PREVIEW__?: {
            storyRenders?: ReadonlyArray<{ readonly phase?: string }>;
          };
        }
      ).__STORYBOOK_PREVIEW__;
      const current = preview?.storyRenders?.[0]?.phase;
      return current === "finished" || current === "errored" ? current : null;
    });
    if (phase !== null) {
      return phase;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Story render did not finish within ${timeoutMs}ms`);
}

async function checkStory(
  page: WebViewPage,
  errors: ConsoleError[],
  baseUrl: string,
  storyId: string,
  theme: (typeof THEMES)[number],
  isFirstOnPage: boolean,
): Promise<StoryCheckResult> {
  errors.length = 0;

  if (!isFirstOnPage) {
    if (CONCURRENCY === 1) {
      await page.goto("about:blank");
      await page.view.cdp("Storage.clearDataForOrigin", {
        origin: baseUrl,
        storageTypes: "all",
      });
    } else {
      await page.evaluate(
        "(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} })()",
      );
    }
  }

  // Suppress addon-a11y's automatic afterEach scan so Axe runs once below
  // with our exact WCAG_TAGS rather than duplicating axe-core execution.
  await page.goto(
    `${baseUrl}/iframe.html?id=${storyId}&viewMode=story&globals=theme:${theme};a11y.manual:!true`,
  );

  const renderPhase = await waitForStoryRenderPhase(page, STORY_TIMEOUT_MS);
  await page.evaluate(() => document.fonts.ready);

  if (renderPhase === "errored") {
    const errorText = await page.evaluate(() => {
      const el = document.querySelector(".sb-errordisplay");
      return el?.textContent?.trim() || "Story render entered errored phase";
    });
    errors.push({ storyId, theme, message: errorText });
  }

  const axeResults = await page.runAxe(WCAG_TAGS);

  const a11yViolations = axeResults.violations.map((violation) => ({
    storyId,
    theme,
    rule: violation.id,
    impact: violation.impact ?? "unknown",
    help: violation.id,
    nodeCount: violation.nodes.length,
  }));

  return { consoleErrors: [...errors], a11yViolations };
}

const staticDir = await buildStaticStorybook();
const storyIds = await fetchStoryIds(staticDir);
if (storyIds.length === 0) {
  throw new Error("No stories found in Storybook index.");
}

const server = startStaticServer(staticDir);
const baseUrl = `http://127.0.0.1:${server.port}`;

try {
  const tasks: readonly StoryCheckTask[] = storyIds.flatMap((storyId) =>
    THEMES.map((theme) => ({ storyId, theme })),
  );
  const results = new Array<StoryCheckResult>(tasks.length);
  let nextIndex = 0;

  try {
    const workerCount = Math.min(CONCURRENCY, tasks.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        let activeStoryId = "";
        let activeTheme: (typeof THEMES)[number] = "light";
        const errors: ConsoleError[] = [];
        const page = WebViewPage.create({
          onConsoleError: (message) => {
            errors.push({
              storyId: activeStoryId,
              theme: activeTheme,
              message,
            });
          },
          onPageError: (message) => {
            errors.push({
              storyId: activeStoryId,
              theme: activeTheme,
              message,
            });
          },
        });
        try {
          let isFirstOnPage = true;
          while (true) {
            const idx = nextIndex++;
            const task = tasks[idx];
            if (!task) break;
            activeStoryId = task.storyId;
            activeTheme = task.theme;
            results[idx] = await checkStory(
              page,
              errors,
              baseUrl,
              task.storyId,
              task.theme,
              isFirstOnPage,
            );
            isFirstOnPage = false;
          }
        } finally {
          page.close();
        }
      }),
    );
  } finally {
    closeAllWebViews();
  }

  const allErrors = results.flatMap((r) => r.consoleErrors);
  const allViolations = results.flatMap((r) => r.a11yViolations);

  if (allErrors.length > 0) {
    console.error(
      `Found ${allErrors.length} console error(s) across stories:\n`,
    );
    for (const { storyId, theme, message } of allErrors) {
      console.error(`  [${storyId}] (${theme}) ${message}`);
    }
  }

  if (allViolations.length > 0) {
    console.error(
      `\nFound ${allViolations.length} accessibility violation(s) across stories:\n`,
    );
    for (const {
      storyId,
      theme,
      rule,
      impact,
      help,
      nodeCount,
    } of allViolations) {
      console.error(
        `  [${storyId}] (${theme}) ${rule} (${impact}): ${help} -- ${nodeCount} node(s)`,
      );
    }
  }

  if (allErrors.length > 0 || allViolations.length > 0) {
    process.exitCode = 1;
  } else {
    console.log(
      `Checked ${storyIds.length} stor${storyIds.length === 1 ? "y" : "ies"} x ${THEMES.length} themes -- no console errors, no accessibility violations.`,
    );
  }
} finally {
  server.stop(true);
}
