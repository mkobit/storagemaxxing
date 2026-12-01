import { expect } from "bun:test";
import { buildAndServeDist, type ServedDist } from "../scripts/web-server";
import {
  closeAllWebViews,
  WebViewLocator,
  WebViewPage,
  type CreateWebViewPageOptions,
} from "../scripts/webview-page";

let defaultServerPromise: Promise<ServedDist> | undefined;
let drillServerPromise: Promise<ServedDist> | undefined;
const activeServers: ServedDist[] = [];

function registerCleanup(): void {
  if (activeServers.length === 1) {
    process.on("exit", () => {
      closeAllWebViews();
      for (const s of activeServers) {
        s.stop();
      }
    });
  }
}

export async function getDefaultBaseUrl(): Promise<string> {
  if (!defaultServerPromise) {
    defaultServerPromise = buildAndServeDist().then((served) => {
      activeServers.push(served);
      registerCleanup();
      return served;
    });
  }
  return (await defaultServerPromise).url;
}

export async function getDrillFixtureBaseUrl(): Promise<string> {
  if (!drillServerPromise) {
    drillServerPromise = buildAndServeDist({
      env: { E2E_DRILL_FIXTURE: "true" },
    }).then((served) => {
      activeServers.push(served);
      registerCleanup();
      return served;
    });
  }
  return (await drillServerPromise).url;
}

export function registerWebViewCleanup(): void {
  // Process-wide cleanup is registered when the shared test server starts.
}

export async function withWebViewPage(
  baseUrl: string,
  fn: (page: WebViewPage) => Promise<void>,
  options: CreateWebViewPageOptions = {},
): Promise<void> {
  const page = WebViewPage.create(options);
  try {
    await page.goto(baseUrl);
    await fn(page);
  } finally {
    page.close();
  }
}

const DEFAULT_ASSERT_TIMEOUT_MS = 10_000;
const ASSERT_POLL_MS = 50;

function matchesExpected(actual: string, expected: string | RegExp): boolean {
  if (typeof expected === "string") {
    return actual.trim() === expected.trim();
  }
  return expected.test(actual);
}

async function pollUntil(
  check: () => Promise<string | null>,
  timeoutMs = DEFAULT_ASSERT_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "Assertion timed out";
  while (Date.now() < deadline) {
    const failure = await check();
    if (failure === null) {
      return;
    }
    lastError = failure;
    await new Promise((r) => setTimeout(r, ASSERT_POLL_MS));
  }
  throw new Error(lastError);
}

export function expectLocator(locator: WebViewLocator) {
  return {
    async toBeVisible(options?: { readonly timeout?: number }): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        return snap.count > 0 && snap.visible
          ? null
          : `Expected locator to be visible (count=${snap.count}, visible=${snap.visible})`;
      }, options?.timeout);
    },

    async toBeHidden(options?: { readonly timeout?: number }): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        return snap.count === 0 || !snap.visible
          ? null
          : `Expected locator to be hidden (count=${snap.count}, visible=${snap.visible})`;
      }, options?.timeout);
    },

    async toBeEnabled(options?: { readonly timeout?: number }): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        return snap.count > 0 && snap.enabled
          ? null
          : `Expected locator to be enabled (count=${snap.count}, enabled=${snap.enabled})`;
      }, options?.timeout);
    },

    async toBeDisabled(options?: { readonly timeout?: number }): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        return snap.count > 0 && !snap.enabled
          ? null
          : `Expected locator to be disabled (count=${snap.count}, enabled=${snap.enabled})`;
      }, options?.timeout);
    },

    async toBeChecked(options?: { readonly timeout?: number }): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        return snap.count > 0 && snap.checked
          ? null
          : `Expected locator to be checked (count=${snap.count}, checked=${snap.checked})`;
      }, options?.timeout);
    },

    async toHaveText(
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        if (snap.count === 0) return "Expected element to exist for toHaveText";
        return matchesExpected(snap.text, expected)
          ? null
          : `Expected text ${String(expected)}, got "${snap.text}"`;
      }, options?.timeout);
    },

    async toContainText(
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        if (snap.count === 0)
          return "Expected element to exist for toContainText";
        const ok =
          typeof expected === "string"
            ? snap.text.includes(expected)
            : expected.test(snap.text);
        return ok
          ? null
          : `Expected text to contain ${String(expected)}, got "${snap.text}"`;
      }, options?.timeout);
    },

    async toHaveValue(
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        if (snap.count === 0)
          return "Expected element to exist for toHaveValue";
        return matchesExpected(snap.value, expected)
          ? null
          : `Expected value ${String(expected)}, got "${snap.value}"`;
      }, options?.timeout);
    },

    async toHaveCount(
      expected: number,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const count = await locator.count();
        return count === expected
          ? null
          : `Expected count ${expected}, got ${count}`;
      }, options?.timeout);
    },

    async toHaveAttribute(
      name: string,
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const actual = await locator.getAttribute(name);
        if (actual === null) {
          return `Expected attribute "${name}" to exist`;
        }
        return matchesExpected(actual, expected)
          ? null
          : `Expected attribute "${name}"=${String(expected)}, got "${actual}"`;
      }, options?.timeout);
    },

    async toHaveClass(
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        if (snap.count === 0)
          return "Expected element to exist for toHaveClass";
        const ok =
          typeof expected === "string"
            ? snap.className.split(/\s+/).includes(expected)
            : expected.test(snap.className);
        return ok
          ? null
          : `Expected class ${String(expected)}, got "${snap.className}"`;
      }, options?.timeout);
    },
    async toHaveAccessibleName(
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const snap = await locator.snapshot();
        if (snap.count === 0)
          return "Expected element to exist for toHaveAccessibleName";
        return matchesExpected(snap.accessibleName, expected)
          ? null
          : `Expected accessible name ${String(expected)}, got "${snap.accessibleName}"`;
      }, options?.timeout);
    },

    async toHaveCSS(
      property: string,
      expected: string | RegExp,
      options?: { readonly timeout?: number },
    ): Promise<void> {
      await pollUntil(async () => {
        const value = await locator.evaluateCss(property);
        if (value === null) {
          return `Expected element to exist for toHaveCSS("${property}")`;
        }
        return matchesExpected(value, expected)
          ? null
          : `Expected CSS "${property}"=${String(expected)}, got "${value}"`;
      }, options?.timeout);
    },

    not: {
      async toHaveClass(
        expected: string | RegExp,
        options?: { readonly timeout?: number },
      ): Promise<void> {
        await pollUntil(async () => {
          const snap = await locator.snapshot();
          if (snap.count === 0)
            return "Expected element to exist for not.toHaveClass";
          const has =
            typeof expected === "string"
              ? snap.className.split(/\s+/).includes(expected)
              : expected.test(snap.className);
          return !has
            ? null
            : `Expected not to have class ${String(expected)}, got "${snap.className}"`;
        }, options?.timeout);
      },

      async toBeVisible(options?: {
        readonly timeout?: number;
      }): Promise<void> {
        await pollUntil(async () => {
          const snap = await locator.snapshot();
          return snap.count === 0 || !snap.visible
            ? null
            : `Expected locator not to be visible (count=${snap.count}, visible=${snap.visible})`;
        }, options?.timeout);
      },

      async toContainText(
        expected: string | RegExp,
        options?: { readonly timeout?: number },
      ): Promise<void> {
        await pollUntil(async () => {
          const snap = await locator.snapshot();
          if (snap.count === 0) return null;
          const ok =
            typeof expected === "string"
              ? snap.text.includes(expected)
              : expected.test(snap.text);
          return !ok
            ? null
            : `Expected text not to contain ${String(expected)}, got "${snap.text}"`;
        }, options?.timeout);
      },

      async toHaveText(
        expected: string | RegExp,
        options?: { readonly timeout?: number },
      ): Promise<void> {
        await pollUntil(async () => {
          const snap = await locator.snapshot();
          if (snap.count === 0) return null;
          return !matchesExpected(snap.text, expected)
            ? null
            : `Expected text not to equal ${String(expected)}, got "${snap.text}"`;
        }, options?.timeout);
      },

      async toBeChecked(options?: {
        readonly timeout?: number;
      }): Promise<void> {
        await pollUntil(async () => {
          const snap = await locator.snapshot();
          return snap.count > 0 && !snap.checked
            ? null
            : `Expected locator not to be checked (count=${snap.count}, checked=${snap.checked})`;
        }, options?.timeout);
      },
    },
  };
}

export async function pollPass<T>(
  fn: () => Promise<T>,
  assertFn: (value: T) => void,
  timeoutMs = DEFAULT_ASSERT_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      assertFn(value);
      return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((r) => setTimeout(r, ASSERT_POLL_MS));
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("pollPass timed out");
}

export async function pollEqual<T>(
  fn: () => Promise<T>,
  expected: T,
  timeoutMs = DEFAULT_ASSERT_TIMEOUT_MS,
): Promise<void> {
  await pollPass(fn, (value) => expect(value).toEqual(expected), timeoutMs);
}
