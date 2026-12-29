import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import { UmPointSchema } from "./GridInstallation";
import {
  CableRouteIdSchema,
  ConnectionIdSchema,
  PlacedPartIdSchema,
  PortIdSchema,
} from "./Ids";

/** Reference to a specific port on a placed part. */
export const PortRefSchema = z
  .object({
    placedPartId: PlacedPartIdSchema,
    portId: PortIdSchema,
  })
  .readonly();

export type PortRef = z.infer<typeof PortRefSchema>;

/** Two-port edge joining two placed parts. */
export const ConnectionSchema = z
  .object({
    id: ConnectionIdSchema,
    from: PortRefSchema,
    to: PortRefSchema,
  })
  .readonly();

export type Connection = z.infer<typeof ConnectionSchema>;

/** Discriminated union of hops along a multi-hop {@link CableRoute}. */
export const CableHopSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("device"),
      placedPartId: PlacedPartIdSchema,
      portId: PortIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("channel"),
      placedPartId: PlacedPartIdSchema,
      entryPortId: PortIdSchema,
      exitPortId: PortIdSchema,
    })
    .readonly(),
  z
    .object({
      kind: z.literal("openSpan"),
      start: UmPointSchema,
      end: UmPointSchema,
    })
    .readonly(),
]);

export type CableHop = z.infer<typeof CableHopSchema>;

const NonNegativeUmSchema = MicrometresSchema.refine((v) => v >= 0, {
  message: "Length must be non-negative",
});

const PositiveUmSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Diameter must be positive",
});

/** Multi-hop cable path with minimum bend radius and bundle diameter capacity. */
export const CableRouteSchema = z
  .object({
    id: CableRouteIdSchema,
    name: z.string().min(1).optional(),
    minBendRadius: NonNegativeUmSchema,
    bundleDiameter: PositiveUmSchema,
    hops: z.array(CableHopSchema).readonly(),
  })
  .readonly();

export type CableRoute = z.infer<typeof CableRouteSchema>;

/** True when a route has valid geometry and connects at least two hops. */
export const isValidCableRoute = (route: CableRoute): boolean =>
  route.minBendRadius >= 0 &&
  route.bundleDiameter > 0 &&
  route.hops.length >= 2;
