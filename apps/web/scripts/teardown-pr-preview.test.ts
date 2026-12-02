import { describe, expect, it, mock } from "bun:test";
import {
  COMMENT_MARKER,
  formatTeardownCommentBody,
  postOrUpdateComment,
} from "./comment-pr-preview.ts";
import {
  parseTeardownArgs,
  teardownPreviewWorker,
} from "./teardown-pr-preview.ts";

describe("teardown-pr-preview", () => {
  describe("parseTeardownArgs", () => {
    it("parses CLI flags", () => {
      const parsed = parseTeardownArgs(
        [
          "--name",
          "storagemaxxing-web-pr-42",
          "--account-id=acc-123",
          "--cf-token",
          "cf-secret",
        ],
        {},
      );
      expect(parsed).toEqual({
        accountId: "acc-123",
        workerName: "storagemaxxing-web-pr-42",
        cloudflareToken: "cf-secret",
      });
    });

    it("falls back to environment variables", () => {
      const parsed = parseTeardownArgs(["--name=storagemaxxing-web-pr-7"], {
        CLOUDFLARE_ACCOUNT_ID: "acc-env",
        CLOUDFLARE_API_TOKEN: "cf-env",
      });
      expect(parsed).toEqual({
        accountId: "acc-env",
        workerName: "storagemaxxing-web-pr-7",
        cloudflareToken: "cf-env",
      });
    });

    it("throws when required values are missing", () => {
      expect(() => parseTeardownArgs([], {})).toThrow("Missing required");
      expect(() =>
        parseTeardownArgs(["--name", "storagemaxxing-web-pr-7"], {}),
      ).toThrow("CLOUDFLARE_ACCOUNT_ID");
    });
  });

  describe("teardownPreviewWorker", () => {
    async function runTeardownFlow(
      deleteStatus: number,
      deleteBody: string,
    ): Promise<{ readonly commentUpdated: boolean }> {
      const cfCalls: string[] = [];
      const ghCalls: { readonly method?: string; readonly url: string }[] = [];

      const cfFetch = mock(
        (url: string | URL | Request, init?: RequestInit) => {
          cfCalls.push(`${init?.method ?? "GET"} ${String(url)}`);
          return Promise.resolve(
            new Response(deleteBody, { status: deleteStatus }),
          );
        },
      ) as unknown as typeof fetch;

      const ghFetch = mock(
        (url: string | URL | Request, init?: RequestInit) => {
          const urlStr = String(url);
          const method = init?.method ?? "GET";
          ghCalls.push({ method, url: urlStr });
          if (method === "GET") {
            return Promise.resolve(
              new Response(
                JSON.stringify([
                  {
                    id: 101,
                    body: `${COMMENT_MARKER}\n### Preview ready`,
                  },
                ]),
                { status: 200 },
              ),
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify({ id: 101 }), { status: 200 }),
          );
        },
      ) as unknown as typeof fetch;

      await teardownPreviewWorker({
        accountId: "acc-123",
        workerName: "storagemaxxing-web-pr-42",
        cloudflareToken: "cf-token",
        fetchFn: cfFetch,
        log: () => {},
      });

      await postOrUpdateComment({
        repo: "mkobit/storagemaxxing",
        prNumber: 42,
        token: "gh-token",
        body: formatTeardownCommentBody(42, "2026-12-02T12:00:00.000Z"),
        updateOnly: true,
        fetchFn: ghFetch,
      });

      return {
        commentUpdated: ghCalls.some((call) => call.method === "PATCH"),
      };
    }

    it("succeeds on 200 and permits the removal comment", async () => {
      const result = await runTeardownFlow(
        200,
        JSON.stringify({ success: true }),
      );
      expect(result.commentUpdated).toBe(true);
    });

    it("treats 404 as already deleted and permits the removal comment", async () => {
      const result = await runTeardownFlow(
        404,
        JSON.stringify({ success: false, errors: [{ code: 10007 }] }),
      );
      expect(result.commentUpdated).toBe(true);
    });

    it("fails on 403 and preserves the prior comment", async () => {
      const ghFetch = mock(() =>
        Promise.resolve(new Response("[]", { status: 200 })),
      ) as unknown as typeof fetch;

      const cfFetch = mock(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ success: false, message: "Forbidden" }),
            {
              status: 403,
            },
          ),
        ),
      ) as unknown as typeof fetch;

      await expect(
        teardownPreviewWorker({
          accountId: "acc-123",
          workerName: "storagemaxxing-web-pr-42",
          cloudflareToken: "cf-token",
          fetchFn: cfFetch,
          log: () => {},
        }),
      ).rejects.toThrow(
        'Failed to delete Cloudflare Worker "storagemaxxing-web-pr-42" (403)',
      );

      expect(ghFetch).not.toHaveBeenCalled();
    });

    it("fails on 5xx and preserves the prior comment", async () => {
      for (const status of [500, 502, 503]) {
        const ghFetch = mock(() =>
          Promise.resolve(new Response("[]", { status: 200 })),
        ) as unknown as typeof fetch;

        const cfFetch = mock(() =>
          Promise.resolve(new Response("Upstream error", { status })),
        ) as unknown as typeof fetch;

        await expect(
          teardownPreviewWorker({
            accountId: "acc-123",
            workerName: "storagemaxxing-web-pr-42",
            cloudflareToken: "cf-token",
            fetchFn: cfFetch,
            log: () => {},
          }),
        ).rejects.toThrow(
          `Failed to delete Cloudflare Worker "storagemaxxing-web-pr-42" (${status})`,
        );

        expect(ghFetch).not.toHaveBeenCalled();
      }
    });
  });
});
