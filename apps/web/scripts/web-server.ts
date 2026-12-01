import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const DEFAULT_BUILD_TIMEOUT_MS = 120_000;

export type BuildDistOptions = {
  readonly webRoot?: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly env?: Record<string, string | undefined>;
};

export type ServedDist = {
  readonly url: string;
  readonly outDir: string;
  readonly stop: () => void;
};

/**
 * Parses an optional `--url=<url>` or `--url <url>` CLI flag.
 * Returns `undefined` when no `--url` flag is present.
 */
export function parseUrlArg(args: readonly string[]): string | undefined {
  let rawUrl: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--url") {
      rawUrl = args[i + 1];
      if (!rawUrl || rawUrl.startsWith("--")) {
        throw new Error("--url requires a non-empty URL value");
      }
      break;
    }
    if (arg.startsWith("--url=")) {
      rawUrl = arg.slice("--url=".length);
      if (!rawUrl) {
        throw new Error("--url requires a non-empty URL value");
      }
      break;
    }
  }

  if (rawUrl === undefined) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid --url value "${rawUrl}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Invalid --url protocol "${parsed.protocol}"; expected http: or https:`,
    );
  }

  return parsed.toString().replace(/\/+$/, "");
}

export type ResponseFactory = (
  body?: Bun.BunFile | string | null,
  init?: ResponseInit,
) => Response;

const defaultResponseFactory: ResponseFactory = (body, init) =>
  new Response(body ?? null, init);

/**
 * Creates a Bun `fetch` handler that serves static files from `distDir`
 * with path-traversal protection, immutable asset caching, and SPA fallback to `index.html`.
 */
export function createStaticSpaHandler(
  distDir: string,
  createResponse: ResponseFactory = defaultResponseFactory,
): (req: Request) => Promise<Response> {
  const resolvedRoot = resolve(distDir);

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      return createResponse("Bad Request", { status: 400 });
    }

    const rel = decodedPath === "/" ? "/index.html" : decodedPath;
    const filePath = resolve(resolvedRoot, `.${rel}`);
    if (!filePath.startsWith(`${resolvedRoot}/`) && filePath !== resolvedRoot) {
      return createResponse("Forbidden", { status: 403 });
    }

    const file = Bun.file(filePath);
    if (await file.exists()) {
      const headers: Record<string, string> = rel.startsWith("/assets/")
        ? { "cache-control": "public, max-age=3600, immutable" }
        : {};
      return createResponse(file, { headers });
    }

    if (!rel.startsWith("/assets/")) {
      const indexFile = Bun.file(resolve(resolvedRoot, "index.html"));
      if (await indexFile.exists()) {
        return createResponse(indexFile);
      }
    }

    return createResponse("Not found", { status: 404 });
  };
}

/**
 * Starts an in-process `Bun.serve` static SPA server on `127.0.0.1:0`.
 */
export function startStaticSpaServer(distDir: string) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: createStaticSpaHandler(distDir),
  });
}

/**
 * Builds `@storagemaxxing/web` into `outDir` using `vite build` with a hard timeout
 * and process-group cleanup.
 */
async function buildDist(
  outDir: string,
  options: BuildDistOptions = {},
): Promise<void> {
  options.signal?.throwIfAborted();

  const webRoot = options.webRoot ?? resolve(import.meta.dirname, "..");
  const timeoutMs = options.timeoutMs ?? DEFAULT_BUILD_TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([timeoutSignal, options.signal])
    : timeoutSignal;

  const proc = Bun.spawn(
    ["bun", "run", "build", "--", "--outDir", outDir, "--emptyOutDir"],
    {
      cwd: webRoot,
      env: options.env ? { ...process.env, ...options.env } : undefined,
      detached: true,
      stdout: "inherit",
      stderr: "inherit",
    },
  );

  let exited = false;
  const onAbort = (): void => {
    try {
      process.kill(-proc.pid, "SIGKILL");
    } catch {
      // Process group already exited
    }
  };
  signal.addEventListener("abort", onAbort, { once: true });

  try {
    const exitCode = await proc.exited;
    exited = true;
    signal.throwIfAborted();
    if (exitCode !== 0) {
      throw new Error(`Web build failed with exit code ${exitCode}`);
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    if (!exited) {
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch {
        // Process group already exited
      }
      await proc.exited;
    }
  }
}

/**
 * Builds `@storagemaxxing/web` into an isolated temporary directory and serves it
 * on `127.0.0.1:0` with SPA fallback. Call `stop()` in `finally` to shut down the
 * server and remove the temporary build output.
 */
export async function buildAndServeDist(
  options: BuildDistOptions = {},
): Promise<ServedDist> {
  options.signal?.throwIfAborted();
  const outDir = mkdtempSync(resolve(tmpdir(), "storagemaxxing-web-dist-"));

  try {
    await buildDist(outDir, options);
    const server = startStaticSpaServer(outDir);
    return {
      url: `http://127.0.0.1:${server.port}`,
      outDir,
      stop: () => {
        server.stop(true);
        rmSync(outDir, { recursive: true, force: true });
      },
    };
  } catch (error) {
    rmSync(outDir, { recursive: true, force: true });
    throw error;
  }
}
