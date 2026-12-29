import { z } from "zod";
import {
  MicrometresSchema,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";

/** Exact 2D coordinate in integer {@link Micrometres}, relative to a space origin. */
export const UmPointSchema = z
  .object({
    x: MicrometresSchema,
    y: MicrometresSchema,
  })
  .readonly();

export type UmPoint = z.infer<typeof UmPointSchema>;

export const createUmPoint = (x: Micrometres, y: Micrometres): UmPoint =>
  UmPointSchema.parse({ x, y });
