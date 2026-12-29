import type { z } from "zod";

/** One thing to correct in an import document. */
export type ImportDocumentError = {
  /** For example `systems[0].parts[2].width`. Empty: the complete document. */
  readonly path: string;
  /** What is wrong and what is permitted, in words for a person or an agent. */
  readonly reason: string;
};

type Path = readonly PropertyKey[];

/** A document with many problems does not give an endless list. */
const MAX_ERRORS = 50;

const MAX_KEY_LENGTH = 64;

const formatKey = (key: string): string => {
  const short =
    key.length > MAX_KEY_LENGTH ? `${key.slice(0, MAX_KEY_LENGTH)}…` : key;
  return /^[a-z_]\w*$/i.test(short)
    ? `.${short}`
    : `[${JSON.stringify(short)}]`;
};

const formatPath = (path: Path): string =>
  path
    .map((key) =>
      typeof key === "number" ? `[${key}]` : formatKey(String(key)),
    )
    .join("")
    .replace(/^\./, "");

const TYPE_NAMES: Readonly<Record<string, string>> = {
  number: "a number without a unit, for example 15.75",
  int: "a whole number",
  string: "text",
  boolean: "true or false",
  array: "a list",
  object: "an object",
  record: "an object",
};

const isLimit = (
  issue: z.core.$ZodRawIssue,
): issue is z.core.$ZodRawIssue<
  z.core.$ZodIssueTooBig | z.core.$ZodIssueTooSmall
> => issue.code === "too_big" || issue.code === "too_small";

const limitReason = (issue: z.core.$ZodRawIssue): string | undefined => {
  if (!isLimit(issue)) return undefined;
  const limit =
    issue.code === "too_big"
      ? `not more than ${issue.maximum}`
      : issue.inclusive === false
        ? `more than ${issue.minimum}`
        : `${issue.minimum} or more`;
  if (issue.origin === "string") return `Must have ${limit} characters.`;
  return issue.origin === "array"
    ? `Must have ${limit} items.`
    : `Must be ${limit}.`;
};

/** What a field must be, for a value of an incorrect type or choice. */
const expected = (issue: z.core.$ZodRawIssue): string | undefined => {
  if (issue.code === "invalid_type") {
    return TYPE_NAMES[issue.expected] ?? issue.expected;
  }
  return issue.code === "invalid_value"
    ? issue.values.map((value) => JSON.stringify(value)).join(" or ")
    : undefined;
};

/** The reasons that a schema does not give itself. */
const reasonFor: z.core.$ZodErrorMap = (issue) => {
  const wanted = expected(issue);
  if (wanted === undefined) return limitReason(issue);
  return issue.input === undefined
    ? `Missing. It must be ${wanted}.`
    : `Must be ${wanted}.`;
};

const toErrors = (issue: z.core.$ZodIssue): readonly ImportDocumentError[] => {
  if (issue.code === "unrecognized_keys") {
    return issue.keys.map((key) => ({
      path: formatPath([...issue.path, key]),
      reason: "Unknown field. Remove it.",
    }));
  }
  const reason =
    issue.code === "invalid_key" ? issue.issues[0].message : issue.message;
  return [{ path: formatPath(issue.path), reason }];
};

type Checked<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly ImportDocumentError[] };

/** Parse with `schema`, and say what is wrong in the words of the format. */
export const checkDocument = <T>(
  schema: z.ZodType<T>,
  value: unknown,
): Checked<T> => {
  const result = schema.safeParse(value, { error: reasonFor });
  return result.success
    ? { ok: true, value: result.data }
    : {
        ok: false,
        errors: result.error.issues.flatMap(toErrors).slice(0, MAX_ERRORS),
      };
};
