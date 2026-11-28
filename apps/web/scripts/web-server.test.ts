import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import {
  buildAndServeDist,
  createStaticSpaHandler,
  parseUrlArg,
  startStaticSpaServer,
  type ResponseFactory,
} from "./web-server";

type CapturedResponse = {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly bodyText: string;
};

const testResponseFactory: ResponseFactory = (body, init) => {
  const headers = (init?.headers ?? {}) as Readonly<Record<string, string>>;
  const captured: CapturedResponse = {
    status: init?.status ?? 200,
    headers,
    bodyText: typeof body === "string" ? body : (body?.name ?? ""),
  };
  return captured as unknown as Response;
};

function asCaptured(res: Response): CapturedResponse {
  return res as unknown as CapturedResponse;
}

describe("web-server", () => {
  describe("parseUrlArg", () => {
    it("returns undefined when --url is not provided", () => {
      expect(parseUrlArg(["--all", "/layout"])).toBeUndefined();
    });

    it("parses --url=<url> and strips trailing slash", () => {
      expect(parseUrlArg(["--url=http://127.0.0.1:4173/"])).toBe(
        "http://127.0.0.1:4173",
      );
    });

    it("parses --url <url> with https", () => {
      expect(parseUrlArg(["--url", "https://example.com"])).toBe(
        "https://example.com",
      );
    });

    it("throws when --url has no value", () => {
      expect(() => parseUrlArg(["--url="])).toThrow(
        "--url requires a non-empty URL value",
      );
      expect(() => parseUrlArg(["--url", "--all"])).toThrow(
        "--url requires a non-empty URL value",
      );
    });

    it("throws on invalid URL or unsupported protocol", () => {
      expect(() => parseUrlArg(["--url=not-a-url"])).toThrow(
        'Invalid --url value "not-a-url"',
      );
      expect(() => parseUrlArg(["--url=ftp://example.com"])).toThrow(
        'Invalid --url protocol "ftp:"; expected http: or https:',
      );
    });
  });

  describe("createStaticSpaHandler and startStaticSpaServer", () => {
    it("serves static files, asset cache headers, SPA fallback, and rejects missing assets", async () => {
      const tempDir = mkdtempSync(resolve(tmpdir(), "web-server-test-"));

      try {
        mkdirSync(resolve(tempDir, "assets"), { recursive: true });
        writeFileSync(resolve(tempDir, "index.html"), "<html>spa</html>");
        writeFileSync(resolve(tempDir, "assets/app.js"), "console.log(1);");

        const handler = createStaticSpaHandler(tempDir, testResponseFactory);

        const rootRes = asCaptured(
          await handler(new Request("http://127.0.0.1/")),
        );
        expect(rootRes.status).toBe(200);
        expect(rootRes.bodyText).toBe(resolve(tempDir, "index.html"));

        const assetRes = asCaptured(
          await handler(new Request("http://127.0.0.1/assets/app.js")),
        );
        expect(assetRes.status).toBe(200);
        expect(assetRes.headers["cache-control"]).toBe(
          "public, max-age=3600, immutable",
        );
        expect(assetRes.bodyText).toBe(resolve(tempDir, "assets/app.js"));

        const spaFallbackRes = asCaptured(
          await handler(new Request("http://127.0.0.1/spaces/123")),
        );
        expect(spaFallbackRes.status).toBe(200);
        expect(spaFallbackRes.bodyText).toBe(resolve(tempDir, "index.html"));

        const missingAssetRes = asCaptured(
          await handler(new Request("http://127.0.0.1/assets/missing.js")),
        );
        expect(missingAssetRes.status).toBe(404);

        const badEncodingRes = asCaptured(
          await handler(new Request("http://127.0.0.1/%E0%A4%A")),
        );
        expect(badEncodingRes.status).toBe(400);

        const server = startStaticSpaServer(tempDir);
        try {
          expect(server.port).toBeGreaterThan(0);
        } finally {
          server.stop(true);
        }
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  describe("buildAndServeDist", () => {
    it("aborts immediately when passed an already-aborted signal", async () => {
      const controller = new AbortController();
      controller.abort(new Error("aborted before build"));
      await expect(
        buildAndServeDist({ signal: controller.signal }),
      ).rejects.toThrow("aborted before build");
    });
  });
});
