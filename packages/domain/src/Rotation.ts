import { z } from "zod";

export const RotationQuarterTurnsSchema = z.union([
  z.literal(0),
  z.literal(90),
  z.literal(180),
  z.literal(270),
]);

export type RotationQuarterTurns = z.infer<typeof RotationQuarterTurnsSchema>;
