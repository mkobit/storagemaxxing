import { z } from "zod";

/** Who made an entity of a layout: fill (`auto`) or the user (`user`). */
export const OriginSchema = z.enum(["auto", "user"]);
