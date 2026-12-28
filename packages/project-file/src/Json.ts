/** A JSON object with unknown field values. */
export type JsonRecord = Readonly<Record<string, unknown>>;

export type JsonParseResult =
  { readonly ok: true; readonly value: unknown } | { readonly ok: false };

export const isJsonRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `JSON.parse` that returns a result value and does not throw. */
export const parseJson = (text: string): JsonParseResult => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
};

const sortKeys = (_key: string, value: unknown): unknown =>
  isJsonRecord(value)
    ? Object.fromEntries(
        Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)),
      )
    : value;

/** JSON text with sorted object keys: equal values give equal text. */
export const canonicalJson = (value: unknown): string =>
  JSON.stringify(value, sortKeys);
