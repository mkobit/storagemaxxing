#!/usr/bin/env bun
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  appendFrictionEntry,
  formatFrictionSummary,
  FRICTION_SEVERITIES,
  FRICTION_STATUSES,
  readFrictionEntries,
  summarizeFriction,
  type FrictionSeverity,
  type FrictionStatus,
} from "./friction-log";

const DEFAULT_FRICTION_FILE = join(import.meta.dir, "friction.jsonl");

const USAGE = `Usage:
  bun .agents/durable-records/friction.ts append [options] [summary]
  bun .agents/durable-records/friction.ts summarize [options]

Commands:
  append (add)        Append a structured friction entry to friction.jsonl
  summarize (summary) Summarize open friction counts for retrospectives

Append options:
  --summary <text>     Friction summary (or pass as positional argument)
  --category <name>    Category label (default: other)
  --severity <level>   low | medium | high (default: medium)
  --status <state>     open | resolved (default: open)
  --bead <id>          Related bead ID
  --agent <name>       Agent or session identifier
  --workaround <text>  Workaround or suggested fix
  --json               Print appended entry as JSON

Common options:
  --file <path>        Override JSONL path (default: .agents/durable-records/friction.jsonl)
  --json               Print output as JSON
  -h, --help           Show this help message
`;

function resolveFilePath(flagValue: string | undefined): string {
  return flagValue ?? process.env.FRICTION_LOG_PATH ?? DEFAULT_FRICTION_FILE;
}

function parseSeverity(
  value: string | undefined,
): FrictionSeverity | undefined {
  if (value === undefined) return undefined;
  const match = FRICTION_SEVERITIES.find((level) => level === value);
  if (!match) {
    throw new Error(
      `Invalid severity "${value}". Expected one of: ${FRICTION_SEVERITIES.join(", ")}.`,
    );
  }
  return match;
}

function parseStatus(value: string | undefined): FrictionStatus | undefined {
  if (value === undefined) return undefined;
  const match = FRICTION_STATUSES.find((state) => state === value);
  if (!match) {
    throw new Error(
      `Invalid status "${value}". Expected one of: ${FRICTION_STATUSES.join(", ")}.`,
    );
  }
  return match;
}

async function runAppend(args: readonly string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: {
      summary: { type: "string" },
      category: { type: "string" },
      severity: { type: "string" },
      status: { type: "string" },
      bead: { type: "string" },
      agent: { type: "string" },
      workaround: { type: "string" },
      file: { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const summary = values.summary ?? positionals.join(" ").trim();
  if (!summary) {
    throw new Error(
      "Missing friction summary. Pass --summary or a positional message.",
    );
  }

  const entry = await appendFrictionEntry(resolveFilePath(values.file), {
    summary,
    category: values.category,
    severity: parseSeverity(values.severity),
    status: parseStatus(values.status),
    bead: values.bead,
    agent: values.agent,
    workaround: values.workaround,
  });

  const output = values.json
    ? `${JSON.stringify(entry)}\n`
    : `Logged friction [${entry.id}] (${entry.severity}/${entry.category}): ${entry.summary}\n`;
  process.stdout.write(output);
}

async function runSummarize(args: readonly string[]): Promise<void> {
  const { values } = parseArgs({
    args: [...args],
    options: {
      file: { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const entries = await readFrictionEntries(resolveFilePath(values.file));
  const summary = summarizeFriction(entries);
  const output = values.json
    ? `${JSON.stringify(summary, null, 2)}\n`
    : `${formatFrictionSummary(summary)}\n`;
  process.stdout.write(output);
}

async function main(): Promise<void> {
  const [command, ...rest] = Bun.argv.slice(2);

  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(USAGE);
    return;
  }

  if (command === "append" || command === "add") {
    await runAppend(rest);
    return;
  }

  if (command === "summarize" || command === "summary") {
    await runSummarize(rest);
    return;
  }

  throw new Error(`Unknown command "${command}". Run with --help for usage.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error: ${message}\n`);
  process.exit(1);
});
