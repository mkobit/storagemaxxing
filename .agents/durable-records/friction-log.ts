import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";

export const FRICTION_SEVERITIES = ["low", "medium", "high"] as const;
export const FRICTION_STATUSES = ["open", "resolved"] as const;

export const frictionEntrySchema = z.object({
  id: z.string().trim().min(1),
  timestamp: z.iso.datetime(),
  status: z.enum(FRICTION_STATUSES),
  category: z.string().trim().min(1),
  severity: z.enum(FRICTION_SEVERITIES),
  summary: z.string().trim().min(1),
  bead: z.string().trim().min(1).optional(),
  agent: z.string().trim().min(1).optional(),
  workaround: z.string().trim().min(1).optional(),
});

export type FrictionSeverity = (typeof FRICTION_SEVERITIES)[number];
export type FrictionStatus = (typeof FRICTION_STATUSES)[number];
export type FrictionEntry = Readonly<z.infer<typeof frictionEntrySchema>>;

export type NewFrictionInput = {
  readonly summary: string;
  readonly category?: string;
  readonly severity?: FrictionSeverity;
  readonly status?: FrictionStatus;
  readonly bead?: string;
  readonly agent?: string;
  readonly workaround?: string;
  readonly id?: string;
  readonly timestamp?: string;
};

export type FrictionSummary = {
  readonly total: number;
  readonly open: number;
  readonly resolved: number;
  readonly byCategory: Readonly<Record<string, number>>;
  readonly bySeverity: Readonly<Record<FrictionSeverity, number>>;
  readonly openEntries: readonly FrictionEntry[];
};

export function createFrictionEntry(input: NewFrictionInput): FrictionEntry {
  return frictionEntrySchema.parse({
    id: input.id ?? `fr-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
    status: input.status ?? "open",
    category: input.category ?? "other",
    severity: input.severity ?? "medium",
    summary: input.summary,
    bead: input.bead,
    agent: input.agent,
    workaround: input.workaround,
  });
}

function parseJsonlLine(line: string, lineNumber: number): FrictionEntry {
  const raw: unknown = (() => {
    try {
      return JSON.parse(line);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid JSON on line ${lineNumber}: ${reason}`, {
        cause: error,
      });
    }
  })();

  const parsed = frictionEntrySchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid friction entry on line ${lineNumber}: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
    );
  }
  return parsed.data;
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export async function readFrictionEntries(
  filePath: string,
): Promise<readonly FrictionEntry[]> {
  const content = await readFile(filePath, "utf8").catch((error: unknown) => {
    if (isEnoent(error)) return undefined;
    throw error;
  });

  if (content === undefined) {
    return [];
  }

  return content
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), lineNumber: index + 1 }))
    .filter(({ line }) => line.length > 0)
    .map(({ line, lineNumber }) => parseJsonlLine(line, lineNumber));
}

export async function appendFrictionEntry(
  filePath: string,
  input: NewFrictionInput,
): Promise<FrictionEntry> {
  const entry = createFrictionEntry(input);
  await mkdir(dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(entry)}\n`, "utf8");
  return entry;
}

function incrementCount(
  counts: Readonly<Record<string, number>>,
  key: string,
): Readonly<Record<string, number>> {
  return {
    ...counts,
    [key]: (counts[key] ?? 0) + 1,
  };
}

export function summarizeFriction(
  entries: readonly FrictionEntry[],
): FrictionSummary {
  const openEntries = entries.filter((entry) => entry.status === "open");
  const byCategory = openEntries.reduce<Readonly<Record<string, number>>>(
    (acc, entry) => incrementCount(acc, entry.category),
    {},
  );
  const bySeverity = openEntries.reduce<
    Readonly<Record<FrictionSeverity, number>>
  >(
    (acc, entry) => ({
      ...acc,
      [entry.severity]: acc[entry.severity] + 1,
    }),
    { low: 0, medium: 0, high: 0 },
  );

  return {
    total: entries.length,
    open: openEntries.length,
    resolved: entries.length - openEntries.length,
    byCategory,
    bySeverity,
    openEntries,
  };
}

function formatCategoryCounts(
  byCategory: Readonly<Record<string, number>>,
): string {
  const pairs = Object.entries(byCategory).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (pairs.length === 0) return "none";
  return pairs.map(([category, count]) => `${category}=${count}`).join(", ");
}

function formatOpenEntryLine(entry: FrictionEntry): string {
  const beadSuffix = entry.bead ? ` [${entry.bead}]` : "";
  return `- [${entry.id}] (${entry.severity}/${entry.category})${beadSuffix} ${entry.summary}`;
}

export function formatFrictionSummary(summary: FrictionSummary): string {
  const header = `Friction summary: ${summary.open} open, ${summary.resolved} resolved (${summary.total} total)`;
  if (summary.open === 0) {
    return `${header}\nNo open friction entries.`;
  }

  const severityLine = `Open by severity: high=${summary.bySeverity.high}, medium=${summary.bySeverity.medium}, low=${summary.bySeverity.low}`;
  const categoryLine = `Open by category: ${formatCategoryCounts(summary.byCategory)}`;
  const entryLines = summary.openEntries.map(formatOpenEntryLine);

  return [
    header,
    severityLine,
    categoryLine,
    "Open entries:",
    ...entryLines,
  ].join("\n");
}
