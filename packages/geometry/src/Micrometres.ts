import { z } from "zod";
import { formatFraction, parseFraction } from "./Fraction";

/**
 * Exact integer micrometre length (`1 µm`).
 *
 * Accepted input rounding bounds:
 * - Millimetres (`1 mm = 1,000 µm`): exact.
 * - Fractional inches `>= 1/8 in` (`1/8 in = 3,175 µm`): exact.
 * - Decimal `0.02 in` (`508 µm`): exact.
 * - OpenGrid/Gridfinity 3:2 ratio (`3 × 28 mm = 2 × 42 mm = 84,000 µm`): exact.
 * - `1/16 in` (`1,587.5 µm`): rounds within `±0.5 µm`.
 * - `1/32 in` (`793.75 µm`): rounds within `±0.25 µm`.
 *
 * Stored as a safe JavaScript integer `number` (no `BigInt`, no floats internally).
 */
export const MicrometresSchema = z
  .number()
  .int()
  .refine(Number.isSafeInteger, {
    message: "Micrometres must be a safe integer",
  })
  .brand("um");

export type Micrometres = z.infer<typeof MicrometresSchema>;

/** Exact number of micrometres in one millimetre. */
export const UM_PER_MM = 1_000;

/** Exact number of micrometres in one international inch (25.4 mm). */
export const UM_PER_INCH = 25_400;

/** Brand an integer safe number as {@link Micrometres}. */
export const micrometres = (value: number): Micrometres =>
  MicrometresSchema.parse(value);

/** Convert millimetres to integer {@link Micrometres} (rounds to nearest `1 µm`). */
export const mmToUm = (value: number): Micrometres =>
  micrometres(Math.round(value * UM_PER_MM));

/**
 * Convert inches to integer {@link Micrometres} (rounds to nearest `1 µm`).
 *
 * Exact for `>= 1/8 in` and `0.02 in`. Sub-eighth inputs round within
 * `±0.5 µm` at `1/16 in` and `±0.25 µm` at `1/32 in`.
 */
export const inchesToUm = (value: number): Micrometres =>
  micrometres(Math.round(value * UM_PER_INCH));

/** Convert {@link Micrometres} to floating-point millimetres for display only. */
export const umToMm = (value: Micrometres): number => value / UM_PER_MM;

/** Convert {@link Micrometres} to floating-point inches for display only. */
export const umToInches = (value: Micrometres): number => value / UM_PER_INCH;

export const addUm = (a: Micrometres, b: Micrometres): Micrometres =>
  micrometres(a + b);

export const subUm = (a: Micrometres, b: Micrometres): Micrometres =>
  micrometres(a - b);

export const mulUm = (a: Micrometres, factor: number): Micrometres =>
  micrometres(a * factor);

export const minUm = (a: Micrometres, b: Micrometres): Micrometres =>
  a <= b ? a : b;

export const maxUm = (a: Micrometres, b: Micrometres): Micrometres =>
  a >= b ? a : b;

/** Format {@link Micrometres} as millimetres, trimming unnecessary trailing zeros. */
export const formatUmAsMm = (value: Micrometres): string => {
  const mmValue = umToMm(value);
  const formatted = Number.isInteger(mmValue)
    ? String(mmValue)
    : mmValue.toFixed(3).replace(/\.?0+$/, "");
  return `${formatted} mm`;
};

/** Format {@link Micrometres} as fractional inches with the double-prime suffix. */
export const formatUmAsInches = (value: Micrometres): string =>
  `${formatFraction(umToInches(value))}″`;

const parseSafeUm = (raw: number): Micrometres | null => {
  if (!Number.isFinite(raw)) return null;
  const rounded = Math.round(raw);
  const result = MicrometresSchema.safeParse(rounded);
  return result.success ? result.data : null;
};

/** Parse a millimetre string (optional `mm` suffix) into {@link Micrometres}. */
export const parseMmToUm = (input: string): Micrometres | null => {
  const cleaned = input
    .trim()
    .replace(/\s*mm$/i, "")
    .trim();
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parseSafeUm(parsed * UM_PER_MM) : null;
};

/** Parse an inch string (decimal, fraction, or mixed number) into {@link Micrometres}. */
export const parseInchesToUm = (input: string): Micrometres | null => {
  const cleaned = input
    .trim()
    .replace(/\s*(?:″|"|in\.?)$/i, "")
    .trim();
  if (cleaned === "") return null;
  const parsed = parseFraction(cleaned);
  return parsed !== null && Number.isFinite(parsed)
    ? parseSafeUm(parsed * UM_PER_INCH)
    : null;
};
