import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  appendFrictionEntry,
  createFrictionEntry,
  formatFrictionSummary,
  frictionEntrySchema,
  readFrictionEntries,
  summarizeFriction,
} from "./friction-log";

const CLI_PATH = join(import.meta.dir, "friction.ts");

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "friction-log-test-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

async function runCli(
  args: readonly string[],
  env?: Readonly<Record<string, string>>,
): Promise<{
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}> {
  const proc = Bun.spawn(["bun", CLI_PATH, ...args], {
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout, stderr };
}

describe("friction-log", () => {
  test("createFrictionEntry populates defaults and validates", () => {
    const entry = createFrictionEntry({
      summary: "ESLint rejects let bindings in tests",
    });

    expect(entry.id).toMatch(/^fr-[0-9a-f]{8}$/);
    expect(entry.status).toBe("open");
    expect(entry.category).toBe("other");
    expect(entry.severity).toBe("medium");
    expect(entry.summary).toBe("ESLint rejects let bindings in tests");
    expect(() => frictionEntrySchema.parse(entry)).not.toThrow();
  });

  test("appendFrictionEntry writes valid JSONL lines and readFrictionEntries reads them back", async () => {
    const logPath = join(tempDir, "nested", "friction.jsonl");

    const first = await appendFrictionEntry(logPath, {
      summary: "Worktree missing node_modules",
      category: "env",
      severity: "high",
      bead: "sm-orkv",
    });
    const second = await appendFrictionEntry(logPath, {
      summary: "Knip config needed entry point",
      category: "tooling",
      severity: "low",
      status: "resolved",
      workaround: "Add entry to knip.json",
    });

    const rawLines = readFileSync(logPath, "utf8").trim().split("\n");
    expect(rawLines).toHaveLength(2);

    const entries = await readFrictionEntries(logPath);
    expect(entries).toEqual([first, second]);
  });

  test("readFrictionEntries returns empty array when file does not exist", async () => {
    const entries = await readFrictionEntries(join(tempDir, "missing.jsonl"));
    expect(entries).toEqual([]);
  });

  test("readFrictionEntries throws with line number on malformed JSONL", async () => {
    const logPath = join(tempDir, "bad.jsonl");
    writeFileSync(logPath, '{"not": "valid"}\n', "utf8");

    await expect(readFrictionEntries(logPath)).rejects.toThrow("line 1");
  });

  test("summarizeFriction counts open entries by category and severity", () => {
    const entries = [
      createFrictionEntry({
        id: "fr-1",
        timestamp: "2026-12-04T00:00:00.000Z",
        summary: "Flaky browser test",
        category: "test",
        severity: "high",
        status: "open",
        bead: "sm-1111",
      }),
      createFrictionEntry({
        id: "fr-2",
        timestamp: "2026-12-04T00:01:00.000Z",
        summary: "Missing tsconfig include",
        category: "tooling",
        severity: "medium",
        status: "open",
      }),
      createFrictionEntry({
        id: "fr-3",
        timestamp: "2026-12-04T00:02:00.000Z",
        summary: "Resolved lint rule",
        category: "tooling",
        severity: "low",
        status: "resolved",
      }),
    ];

    const summary = summarizeFriction(entries);
    expect(summary.total).toBe(3);
    expect(summary.open).toBe(2);
    expect(summary.resolved).toBe(1);
    expect(summary.byCategory).toEqual({ test: 1, tooling: 1 });
    expect(summary.bySeverity).toEqual({ low: 0, medium: 1, high: 1 });
    expect(summary.openEntries.map((entry) => entry.id)).toEqual([
      "fr-1",
      "fr-2",
    ]);

    const formatted = formatFrictionSummary(summary);
    expect(formatted).toContain("2 open, 1 resolved (3 total)");
    expect(formatted).toContain("high=1, medium=1, low=0");
    expect(formatted).toContain("test=1, tooling=1");
    expect(formatted).toContain(
      "[fr-1] (high/test) [sm-1111] Flaky browser test",
    );
  });
});

describe("friction CLI", () => {
  test("append and summarize via CLI flags and --json", async () => {
    const logPath = join(tempDir, "friction.jsonl");

    const appendRes = await runCli([
      "append",
      "--file",
      logPath,
      "--category",
      "workflow",
      "--severity",
      "high",
      "--bead",
      "sm-orkv",
      "--json",
      "Subagent needed manual bun install",
    ]);
    expect(appendRes.exitCode).toBe(0);
    const appended = JSON.parse(appendRes.stdout.trim()) as {
      readonly id: string;
      readonly category: string;
      readonly severity: string;
      readonly summary: string;
    };
    expect(appended.category).toBe("workflow");
    expect(appended.severity).toBe("high");
    expect(appended.summary).toBe("Subagent needed manual bun install");

    const resolvedRes = await runCli([
      "append",
      "--file",
      logPath,
      "--status",
      "resolved",
      "--summary",
      "Already fixed",
    ]);
    expect(resolvedRes.exitCode).toBe(0);

    const sumRes = await runCli(["summarize", "--file", logPath, "--json"]);
    expect(sumRes.exitCode).toBe(0);
    const summary = JSON.parse(sumRes.stdout) as {
      readonly total: number;
      readonly open: number;
      readonly resolved: number;
      readonly byCategory: Readonly<Record<string, number>>;
      readonly bySeverity: Readonly<Record<string, number>>;
    };
    expect(summary.total).toBe(2);
    expect(summary.open).toBe(1);
    expect(summary.resolved).toBe(1);
    expect(summary.byCategory).toEqual({ workflow: 1 });
    expect(summary.bySeverity).toEqual({ low: 0, medium: 0, high: 1 });
  });

  test("summarize handles empty/missing log cleanly", async () => {
    const logPath = join(tempDir, "nonexistent.jsonl");
    const res = await runCli(["summarize", "--file", logPath]);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain("0 open, 0 resolved (0 total)");
    expect(res.stdout).toContain("No open friction entries.");
  });

  test("rejects unknown command or missing summary with exit code 1", async () => {
    const unknownRes = await runCli(["bogus"]);
    expect(unknownRes.exitCode).toBe(1);
    expect(unknownRes.stderr).toContain('Unknown command "bogus"');

    const missingSummaryRes = await runCli([
      "append",
      "--file",
      join(tempDir, "f.jsonl"),
    ]);
    expect(missingSummaryRes.exitCode).toBe(1);
    expect(missingSummaryRes.stderr).toContain("Missing friction summary");
  });
});
