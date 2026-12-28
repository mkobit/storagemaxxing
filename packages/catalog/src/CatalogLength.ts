import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";

export const PositiveLengthSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Length must be positive",
});

export const NonNegativeLengthSchema = MicrometresSchema.refine((v) => v >= 0, {
  message: "Length must be non-negative",
});
