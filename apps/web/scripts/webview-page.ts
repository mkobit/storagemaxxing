import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

type ViewportSize = {
  readonly width: number;
  readonly height: number;
};

type AxeViolation = {
  readonly id: string;
  readonly impact?: string | null;
  readonly description: string;
  readonly nodes: readonly { readonly target: readonly string[] }[];
};

export type AxeRunResult = {
  readonly violations: readonly AxeViolation[];
};

type SerializedMatcher =
  string | { readonly source: string; readonly flags: string };

type LocatorStep =
  | {
      readonly kind: "css";
      readonly selector: string;
      readonly hasText?: SerializedMatcher;
    }
  | { readonly kind: "testId"; readonly testId: string }
  | {
      readonly kind: "role";
      readonly role: string;
      readonly name?: SerializedMatcher;
      readonly exact?: boolean;
    }
  | {
      readonly kind: "text";
      readonly text: SerializedMatcher;
      readonly exact?: boolean;
    }
  | {
      readonly kind: "label";
      readonly text: SerializedMatcher;
      readonly exact?: boolean;
    }
  | {
      readonly kind: "title";
      readonly text: SerializedMatcher;
      readonly exact?: boolean;
    }
  | { readonly kind: "nth"; readonly index: number };

type ElementSnapshot = {
  readonly count: number;
  readonly visible: boolean;
  readonly enabled: boolean;
  readonly checked: boolean;
  readonly text: string;
  readonly accessibleName: string;
  readonly value: string;
  readonly className: string;
  readonly rect: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
};

const DEFAULT_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 50;

let cachedAxeSource: string | undefined;

function getAxeSource(): string {
  if (cachedAxeSource !== undefined) {
    return cachedAxeSource;
  }
  const axePath = require.resolve("axe-core/axe.min.js");
  cachedAxeSource = readFileSync(axePath, "utf8");
  return cachedAxeSource;
}

const JS_UNSAFE_CHAR_MAP: Readonly<Record<string, string>> = {
  "<": "\\u003C",
  ">": "\\u003E",
  "/": "\\u002F",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

function serializeForEval(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>/\u2028\u2029]/g,
    (ch) => JS_UNSAFE_CHAR_MAP[ch] ?? ch,
  );
}

function serializeMatcher(matcher: string | RegExp): SerializedMatcher {
  return typeof matcher === "string"
    ? matcher
    : { source: matcher.source, flags: matcher.flags };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function findPlaywrightCachedChrome(): string | undefined {
  const cacheDir = join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(cacheDir)) {
    return undefined;
  }
  try {
    const entries = readdirSync(cacheDir)
      .filter((name) => name.startsWith("chromium_headless_shell-"))
      .sort()
      .reverse();
    for (const entry of entries) {
      const candidate = join(
        cacheDir,
        entry,
        "chrome-headless-shell-linux64",
        "chrome-headless-shell",
      );
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  } catch {
    // Ignore unreadable cache directory
  }
  return undefined;
}

function hasSystemChromeOnPath(): boolean {
  const candidates = [
    "google-chrome-stable",
    "google-chrome",
    "chromium-browser",
    "chromium",
    "brave-browser",
    "microsoft-edge",
  ];
  return candidates.some((bin) => Bun.which(bin) !== null);
}

function resolveBackendOption(): Bun.WebView.ConstructorOptions["backend"] {
  if (process.platform === "darwin") {
    return undefined;
  }
  if (process.env.BUN_CHROME_PATH || hasSystemChromeOnPath()) {
    return "chrome";
  }
  const cached = findPlaywrightCachedChrome();
  if (cached) {
    return { type: "chrome", path: cached };
  }
  return "chrome";
}

function formatConsoleArg(arg: unknown): string {
  if (
    typeof arg === "string" ||
    typeof arg === "number" ||
    typeof arg === "boolean" ||
    arg === null ||
    arg === undefined
  ) {
    return String(arg);
  }
  if (typeof arg === "object" && "description" in arg) {
    const desc = (arg as { readonly description?: unknown }).description;
    if (typeof desc === "string") {
      return desc;
    }
  }
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function buildResolveElementsFn(): string {
  return `((steps) => {
    const toRegexOrStr = (m) =>
      typeof m === "string" ? m : new RegExp(m.source, m.flags);

    const matchesText = (actual, matcher, exact) => {
      const normalized = actual.replace(/\\s+/g, " ").trim();
      const target = toRegexOrStr(matcher);
      if (target instanceof RegExp) {
        return target.test(normalized);
      }
      const normTarget = target.replace(/\\s+/g, " ").trim();
      return exact ? normalized === normTarget : normalized.includes(normTarget);
    };

    const isVisibleEl = (el) => {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const getAccessibleName = (el) => {
      const ariaLabel = el.getAttribute("aria-label");
      if (ariaLabel) return ariaLabel;
      const labelledBy = el.getAttribute("aria-labelledby");
      if (labelledBy) {
        const text = labelledBy
          .split(/\\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
          .trim();
        if (text) return text;
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        if (el.labels && el.labels.length > 0) {
          return Array.from(el.labels).map((l) => l.textContent ?? "").join(" ").trim();
        }
      }
      const title = el.getAttribute("title");
      if (title) return title;
      return (el.textContent ?? "").trim();
    };

    const roleSelector = (role) => {
      switch (role) {
        case "button":
          return 'button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"]';
        case "list":
          return 'ul, ol, [role="list"]';
        case "tab":
          return '[role="tab"]';
        case "row":
          return 'tr, [role="row"]';
        case "cell":
          return 'td, [role="cell"]';
        case "spinbutton":
          return 'input[type="number"], [role="spinbutton"]';
        case "tablist":
          return '[role="tablist"]';
        case "dialog":
          return 'dialog, [role="dialog"]';
        case "textbox":
          return 'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="number"], textarea, [role="textbox"]';
        case "combobox":
          return 'select, [role="combobox"]';
        case "checkbox":
          return 'input[type="checkbox"], [role="checkbox"]';
        case "heading":
          return 'h1, h2, h3, h4, h5, h6, [role="heading"]';
        case "link":
          return 'a[href], [role="link"]';
        case "region":
          return 'section[aria-label], section[aria-labelledby], [role="region"]';
        case "banner":
          return 'header, [role="banner"]';
        case "main":
          return 'main, [role="main"]';
        case "navigation":
          return 'nav, [role="navigation"]';
        default:
          return '[role="' + role + '"]';
      }
    };

    let current = [document];
    for (const step of steps) {
      if (step.kind === "nth") {
        if (step.index === -1) {
          current = current.length > 0 ? [current[current.length - 1]] : [];
        } else {
          current = current[step.index] ? [current[step.index]] : [];
        }
        continue;
      }

      const next = [];
      const seen = new Set();
      const pushUnique = (el) => {
        if (!seen.has(el)) {
          seen.add(el);
          next.push(el);
        }
      };

      for (const root of current) {
        if (step.kind === "css") {
          const matched = root.querySelectorAll(step.selector);
          for (const el of matched) {
            if (step.hasText !== undefined) {
              if (!matchesText(el.textContent ?? "", step.hasText, false)) continue;
            }
            pushUnique(el);
          }
        } else if (step.kind === "testId") {
          const matched = root.querySelectorAll('[data-testid="' + CSS.escape(step.testId) + '"]');
          for (const el of matched) pushUnique(el);
        } else if (step.kind === "role") {
          const matched = root.querySelectorAll(roleSelector(step.role));
          for (const el of matched) {
            if (step.name !== undefined) {
              if (!matchesText(getAccessibleName(el), step.name, Boolean(step.exact))) continue;
            }
            pushUnique(el);
          }
        } else if (step.kind === "text") {
          const all = root.querySelectorAll("*");
          const candidates = [];
          for (const el of all) {
            if (el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
            if (!isVisibleEl(el)) continue;
            const txt = el.textContent ?? "";
            if (matchesText(txt, step.text, Boolean(step.exact))) {
              candidates.push(el);
            }
          }
          for (const el of candidates) {
            const hasMatchingChild = candidates.some((other) => other !== el && el.contains(other));
            if (!hasMatchingChild) pushUnique(el);
          }
        } else if (step.kind === "label") {
          const labels = root.querySelectorAll("label");
          for (const lbl of labels) {
            if (!matchesText(lbl.textContent ?? "", step.text, Boolean(step.exact))) continue;
            const forId = lbl.getAttribute("for");
            if (forId) {
              const target = document.getElementById(forId);
              if (target) pushUnique(target);
            } else {
              const nested = lbl.querySelector("input, select, textarea");
              if (nested) pushUnique(nested);
            }
          }
          const ariaEls = root.querySelectorAll("[aria-label]");
          for (const el of ariaEls) {
            if (matchesText(el.getAttribute("aria-label") ?? "", step.text, Boolean(step.exact))) {
              pushUnique(el);
            }
          }
        } else if (step.kind === "title") {
          const titleEls = root.querySelectorAll("[title]");
          for (const el of titleEls) {
            if (matchesText(el.getAttribute("title") ?? "", step.text, Boolean(step.exact))) {
              pushUnique(el);
            }
          }
        }
      }
      current = next;
    }
    return current;
  })`;
}

export class WebViewLocator {
  readonly #page: WebViewPage;
  readonly #steps: readonly LocatorStep[];

  constructor(page: WebViewPage, steps: readonly LocatorStep[]) {
    this.#page = page;
    this.#steps = steps;
  }

  locator(
    selector: string,
    options?: { readonly hasText?: string | RegExp },
  ): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      {
        kind: "css",
        selector,
        hasText: options?.hasText
          ? serializeMatcher(options.hasText)
          : undefined,
      },
    ]);
  }

  getByTestId(testId: string): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      { kind: "testId", testId },
    ]);
  }

  getByRole(
    role: string,
    options?: { readonly name?: string | RegExp; readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      {
        kind: "role",
        role,
        name: options?.name ? serializeMatcher(options.name) : undefined,
        exact: options?.exact,
      },
    ]);
  }

  getByText(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      {
        kind: "text",
        text: serializeMatcher(text),
        exact: options?.exact,
      },
    ]);
  }

  getByLabel(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      {
        kind: "label",
        text: serializeMatcher(text),
        exact: options?.exact,
      },
    ]);
  }

  getByTitle(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      {
        kind: "title",
        text: serializeMatcher(text),
        exact: options?.exact,
      },
    ]);
  }

  first(): WebViewLocator {
    return this.nth(0);
  }

  last(): WebViewLocator {
    return this.nth(-1);
  }

  nth(index: number): WebViewLocator {
    return new WebViewLocator(this.#page, [
      ...this.#steps,
      { kind: "nth", index },
    ]);
  }

  async snapshot(): Promise<ElementSnapshot> {
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const expr = `(() => {
      const els = (${resolver})(${stepsJson});
      const el = els[0];
      if (!el) {
        return {
          count: 0,
          visible: false,
          enabled: false,
          checked: false,
          text: "",
          accessibleName: "",
          value: "",
          className: "",
          rect: null,
        };
      }
      const style = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const visible = style.display !== "none" && style.visibility !== "hidden" && r.width > 0 && r.height > 0;
      const disabled = Boolean(el.disabled) || el.getAttribute("aria-disabled") === "true";
      const checked = Boolean(el.checked) || el.getAttribute("aria-checked") === "true";
      const value = "value" in el && typeof el.value === "string" ? el.value : "";
      const accessibleName = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
      return {
        count: els.length,
        visible,
        enabled: !disabled,
        checked,
        text: (el.textContent ?? "").trim(),
        accessibleName,
        value,
        className: typeof el.className === "string" ? el.className : (el.getAttribute("class") ?? ""),
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      };
    })()`;
    return await this.#page.evaluate<ElementSnapshot>(expr);
  }

  async count(): Promise<number> {
    return (await this.snapshot()).count;
  }

  async isVisible(): Promise<boolean> {
    return (await this.snapshot()).visible;
  }

  async isEnabled(): Promise<boolean> {
    return (await this.snapshot()).enabled;
  }

  async textContent(): Promise<string> {
    return (await this.snapshot()).text;
  }

  async inputValue(): Promise<string> {
    return (await this.snapshot()).value;
  }

  async getAttribute(name: string): Promise<string | null> {
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const attrJson = serializeForEval(name);
    return await this.#page.evaluate<string | null>(
      `((() => { const el = (${resolver})(${stepsJson})[0]; return el ? el.getAttribute(${attrJson}) : null; })())`,
    );
  }

  async evaluateCss(property: string): Promise<string | null> {
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const propJson = serializeForEval(property);
    return await this.#page.evaluate<string | null>(
      `((() => { const el = (${resolver})(${stepsJson})[0]; return el ? window.getComputedStyle(el).getPropertyValue(${propJson}) : null; })())`,
    );
  }

  async boundingBox(): Promise<{
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null> {
    return (await this.snapshot()).rect;
  }

  async waitFor(options?: {
    readonly state?: "attached" | "detached" | "visible" | "hidden";
    readonly timeout?: number;
  }): Promise<void> {
    const state = options?.state ?? "visible";
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;
    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
      const snap = await this.snapshot();
      if (state === "attached" && snap.count > 0) return;
      if (state === "detached" && snap.count === 0) return;
      if (state === "visible" && snap.count > 0 && snap.visible) return;
      if (state === "hidden" && (snap.count === 0 || !snap.visible)) return;
      await sleep(POLL_INTERVAL_MS);
    }
    throw new Error(
      `Timed out after ${timeout}ms waiting for locator (${JSON.stringify(this.#steps)}) to be ${state}`,
    );
  }

  async #scrollIntoViewAndGetCenter(timeoutMs: number): Promise<{
    readonly x: number;
    readonly y: number;
  }> {
    await this.waitFor({ state: "visible", timeout: timeoutMs });
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const center = await this.#page.evaluate<{
      readonly x: number;
      readonly y: number;
    } | null>(`(() => {
      const el = (${resolver})(${stepsJson})[0];
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!center) {
      throw new Error(
        `Element not found for locator: ${JSON.stringify(this.#steps)}`,
      );
    }
    return center;
  }

  async click(options?: { readonly timeout?: number }): Promise<void> {
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;
    const center = await this.#scrollIntoViewAndGetCenter(timeout);
    await this.#page.view.click(center.x, center.y);
  }

  async fill(
    value: string,
    options?: { readonly timeout?: number },
  ): Promise<void> {
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;
    await this.waitFor({ state: "visible", timeout });
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const valueJson = serializeForEval(value);
    const ok = await this.#page.evaluate<boolean>(`(() => {
      const el = (${resolver})(${stepsJson})[0];
      if (!el) return false;
      el.focus();
      const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) {
        setter.call(el, ${valueJson});
      } else {
        el.value = ${valueJson};
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    if (!ok) {
      throw new Error(
        `Cannot fill missing element: ${JSON.stringify(this.#steps)}`,
      );
    }
  }

  async selectOption(
    value: string,
    options?: { readonly timeout?: number },
  ): Promise<void> {
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;
    await this.waitFor({ state: "visible", timeout });
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const valueJson = serializeForEval(value);
    const ok = await this.#page.evaluate<boolean>(`(() => {
      const el = (${resolver})(${stepsJson})[0];
      if (!(el instanceof HTMLSelectElement)) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      if (setter) {
        setter.call(el, ${valueJson});
      } else {
        el.value = ${valueJson};
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    if (!ok) {
      throw new Error(
        `Cannot selectOption on element: ${JSON.stringify(this.#steps)}`,
      );
    }
  }

  async setInputFiles(filePath: string): Promise<void> {
    await this.waitFor({ state: "attached" });
    const resolver = buildResolveElementsFn();
    const stepsJson = serializeForEval(this.#steps);
    const marker = `sm-upload-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tagged = await this.#page.evaluate<boolean>(`(() => {
      const el = (${resolver})(${stepsJson})[0];
      if (!el) return false;
      el.setAttribute("data-sm-upload", ${serializeForEval(marker)});
      return true;
    })()`);
    if (!tagged) {
      throw new Error(
        `Cannot setInputFiles on missing element: ${JSON.stringify(this.#steps)}`,
      );
    }
    try {
      const { root } = (await this.#page.view.cdp("DOM.getDocument")) as {
        readonly root: { readonly nodeId: number };
      };
      const { nodeId } = (await this.#page.view.cdp("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: `[data-sm-upload="${marker}"]`,
      })) as { readonly nodeId: number };
      await this.#page.view.cdp("DOM.setFileInputFiles", {
        nodeId,
        files: [resolve(filePath)],
      });
    } finally {
      await this.#page.evaluate(`(() => {
        const el = document.querySelector('[data-sm-upload="${marker}"]');
        if (el) el.removeAttribute("data-sm-upload");
      })()`);
    }
  }
}

export type DownloadedFile = {
  readonly suggestedFilename: () => string;
  readonly path: () => Promise<string>;
};

export type CreateWebViewPageOptions = {
  readonly viewport?: ViewportSize;
  readonly onConsoleError?: (message: string) => void;
  readonly onPageError?: (message: string) => void;
  readonly initScripts?: readonly string[];
  readonly clearStorageOnFirstNav?: boolean;
};

export class WebViewPage {
  readonly view: Bun.WebView;
  readonly keyboard: {
    readonly press: (key: string) => Promise<void>;
  };
  readonly #initScripts: readonly string[];
  readonly #viewport: ViewportSize;
  readonly #onPageError?: (message: string) => void;
  #cdpInitialized = false;
  #clearStoragePending: boolean;
  #tempDownloadDirs: string[] = [];

  private constructor(
    view: Bun.WebView,
    options: CreateWebViewPageOptions = {},
  ) {
    this.view = view;
    this.#viewport = options.viewport ?? { width: 1280, height: 800 };
    this.#initScripts = options.initScripts ?? [];
    this.#onPageError = options.onPageError;
    this.#clearStoragePending = options.clearStorageOnFirstNav ?? true;
    this.keyboard = {
      press: async (key: string) => {
        await this.view.press(key as Bun.WebView.VirtualKey);
      },
    };
  }

  static create(options: CreateWebViewPageOptions = {}): WebViewPage {
    const viewport = options.viewport ?? { width: 1280, height: 800 };
    const view = new Bun.WebView({
      width: viewport.width,
      height: viewport.height,
      backend: resolveBackendOption(),
      console: options.onConsoleError
        ? (type, ...args) => {
            if (type === "error") {
              options.onConsoleError?.(args.map(formatConsoleArg).join(" "));
            }
          }
        : undefined,
    });
    return new WebViewPage(view, options);
  }

  async #ensureCdpHooks(): Promise<void> {
    if (this.#cdpInitialized) return;
    this.#cdpInitialized = true;

    if (process.platform !== "darwin") {
      await this.view.cdp("Emulation.setDeviceMetricsOverride", {
        width: this.#viewport.width,
        height: this.#viewport.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
    }

    if (this.#onPageError) {
      await this.view.cdp("Runtime.enable");
      this.view.addEventListener("Runtime.exceptionThrown", (event) => {
        const data = (
          event as unknown as {
            readonly data?: {
              readonly exceptionDetails?: {
                readonly text?: string;
                readonly exception?: { readonly description?: string };
              };
            };
          }
        ).data;
        const msg =
          data?.exceptionDetails?.exception?.description ??
          data?.exceptionDetails?.text ??
          "Uncaught page exception";
        this.#onPageError?.(msg);
      });
    }

    if (this.#initScripts.length > 0) {
      await this.view.cdp("Page.enable");
      for (const source of this.#initScripts) {
        await this.view.cdp("Page.addScriptToEvaluateOnNewDocument", {
          source,
        });
      }
    }
  }

  async goto(url: string): Promise<void> {
    if (this.#clearStoragePending) {
      this.#clearStoragePending = false;
      await this.view.navigate("about:blank");
      await this.#ensureCdpHooks();
      await this.view.cdp("Storage.clearDataForOrigin", {
        origin: new URL(url).origin,
        storageTypes: "all",
      });
      await this.view.navigate(url);
      return;
    }

    await this.view.navigate(url);
    await this.#ensureCdpHooks();
  }

  async reload(): Promise<void> {
    await this.view.reload();
  }

  async resize(width: number, height: number): Promise<void> {
    await this.view.resize(width, height);
  }

  async evaluate<T, A = undefined>(
    fnOrExpr: string | ((arg: A) => T),
    arg?: A,
  ): Promise<T> {
    if (typeof fnOrExpr === "string") {
      return (await this.view.evaluate(fnOrExpr)) as T;
    }
    const serializedArg = arg === undefined ? "" : serializeForEval(arg);
    return (await this.view.evaluate(
      `(${fnOrExpr.toString()})(${serializedArg})`,
    )) as T;
  }

  locator(
    selector: string,
    options?: { readonly hasText?: string | RegExp },
  ): WebViewLocator {
    return new WebViewLocator(this, [
      {
        kind: "css",
        selector,
        hasText: options?.hasText
          ? serializeMatcher(options.hasText)
          : undefined,
      },
    ]);
  }

  getByTestId(testId: string): WebViewLocator {
    return new WebViewLocator(this, [{ kind: "testId", testId }]);
  }

  getByRole(
    role: string,
    options?: { readonly name?: string | RegExp; readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this, [
      {
        kind: "role",
        role,
        name: options?.name ? serializeMatcher(options.name) : undefined,
        exact: options?.exact,
      },
    ]);
  }

  getByText(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this, [
      { kind: "text", text: serializeMatcher(text), exact: options?.exact },
    ]);
  }

  getByLabel(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this, [
      { kind: "label", text: serializeMatcher(text), exact: options?.exact },
    ]);
  }

  getByTitle(
    text: string | RegExp,
    options?: { readonly exact?: boolean },
  ): WebViewLocator {
    return new WebViewLocator(this, [
      { kind: "title", text: serializeMatcher(text), exact: options?.exact },
    ]);
  }

  async waitForSelector(
    selector: string,
    options?: {
      readonly timeout?: number;
      readonly state?: "attached" | "detached" | "visible" | "hidden";
    },
  ): Promise<void> {
    await this.locator(selector).waitFor(options);
  }

  async screenshot(options?: {
    readonly path?: string;
    readonly fullPage?: boolean;
  }): Promise<Buffer> {
    let buf: Buffer;
    if (options?.fullPage) {
      const { data } = (await this.view.cdp("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      })) as { readonly data: string };
      buf = Buffer.from(data, "base64");
    } else {
      buf = await this.view.screenshot({ encoding: "buffer" });
    }
    if (options?.path) {
      mkdirSync(dirname(options.path), { recursive: true });
      writeFileSync(options.path, buf);
    }
    return buf;
  }

  async runAxe(tags: readonly string[]): Promise<AxeRunResult> {
    const hasAxe = await this.evaluate<boolean>(
      "typeof window.axe !== 'undefined'",
    );
    if (!hasAxe) {
      await this.evaluate(`(() => { ${getAxeSource()}; return true; })()`);
    }
    const tagsJson = serializeForEval(tags);
    return await this.evaluate<AxeRunResult>(
      `window.axe.run(document, { runOnly: { type: "tag", values: ${tagsJson} } })`,
    );
  }

  async grantClipboardPermissions(): Promise<void> {
    await this.view.cdp("Browser.grantPermissions", {
      permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
    });
  }

  async waitForDownload(
    trigger: () => Promise<void>,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<DownloadedFile> {
    const downloadDir = mkdtempSync(join(tmpdir(), "sm-webview-dl-"));
    this.#tempDownloadDirs.push(downloadDir);

    await this.view.cdp("Browser.setDownloadBehavior", {
      behavior: "allowAndName",
      downloadPath: downloadDir,
      eventsEnabled: true,
    });

    let suggestedFilename = "";
    let guid = "";

    const completed = new Promise<void>((resolveDl, rejectDl) => {
      const timer = setTimeout(() => {
        rejectDl(
          new Error(`Timed out waiting for download after ${timeoutMs}ms`),
        );
      }, timeoutMs);

      const onBegin = (event: Event): void => {
        const data = (
          event as Event & {
            readonly data?: {
              readonly guid?: string;
              readonly suggestedFilename?: string;
            };
          }
        ).data;
        if (data?.guid) guid = data.guid;
        if (data?.suggestedFilename) suggestedFilename = data.suggestedFilename;
      };

      const onProgress = (event: Event): void => {
        const data = (
          event as Event & {
            readonly data?: { readonly state?: string; readonly guid?: string };
          }
        ).data;
        if (data?.state === "completed" && (!guid || data.guid === guid)) {
          clearTimeout(timer);
          this.view.removeEventListener("Browser.downloadWillBegin", onBegin);
          this.view.removeEventListener("Browser.downloadProgress", onProgress);
          resolveDl();
        }
      };

      this.view.addEventListener("Browser.downloadWillBegin", onBegin);
      this.view.addEventListener("Browser.downloadProgress", onProgress);
    });

    await trigger();
    await completed;

    const filePath = join(downloadDir, guid);
    return {
      suggestedFilename: () => suggestedFilename,
      path: async () => filePath,
    };
  }

  close(): void {
    this.view.close();
    for (const dir of this.#tempDownloadDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
    this.#tempDownloadDirs = [];
  }
}

export function closeAllWebViews(): void {
  Bun.WebView.closeAll();
}
