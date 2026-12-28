import type { z } from "zod";
import { isJsonRecord } from "./Json";

const keepsArray = (raw: readonly unknown[], parsed: unknown): boolean =>
  Array.isArray(parsed) &&
  raw.length === parsed.length &&
  raw.every((item, i) => keepsAllData(item, parsed[i]));

const keepsRecord = (raw: object, parsed: unknown): boolean =>
  isJsonRecord(parsed) &&
  Object.entries(raw).every(
    ([key, value]) =>
      value === undefined ||
      (Object.hasOwn(parsed, key) && keepsAllData(value, parsed[key])),
  );

const keepsAllData = (raw: unknown, parsed: unknown): boolean => {
  if (Array.isArray(raw)) return keepsArray(raw, parsed);
  if (isJsonRecord(raw)) return keepsRecord(raw, parsed);
  return raw === parsed;
};

/**
 * Parse data that came from storage or a link. The domain schemas drop unknown
 * fields. That is data loss at the next save, so it counts as a failed read.
 */
export const readStrict = <T>(schema: z.ZodType<T>, raw: unknown): T | null => {
  const result = schema.safeParse(raw);
  return result.success && keepsAllData(raw, result.data) ? result.data : null;
};
