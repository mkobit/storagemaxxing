import { HexColorSchema } from "@storagemaxxing/domain/Colors";
import { IMPORT_LIMITS } from "@storagemaxxing/domain/ImportContents";
import { MAX_COUNT } from "@storagemaxxing/domain/Pack";
import { PartLinkSchema } from "@storagemaxxing/domain/PartLinks";
import {
  DisplayUnitSchema,
  SpaceKindSchema,
  type DisplayUnit,
} from "@storagemaxxing/domain/Planning";
import {
  micrometres,
  UM_PER_INCH,
  UM_PER_MM,
} from "@storagemaxxing/geometry/Micrometres";
import { z } from "zod";
import { isJsonRecord } from "./Json";

const headerShape = {
  format: z.literal("storagemaxxing-import"),
  version: z.literal(1, {
    error: "Unknown version. This app reads version 1.",
  }),
  /** The unit of each length in the document. */
  units: DisplayUnitSchema,
};

/** What a reader must know before it can read the other fields. */
export const ImportHeaderSchema = z.object(headerShape);

/** Control characters, and characters that change the direction of text. */
const HIDDEN_CHARACTER = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u;

const TextSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((text) => !HIDDEN_CHARACTER.test(text) && !/<[a-z!/?]/i.test(text), {
    message: "Must be one line of plain text, without HTML.",
  });

const KeySchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/i, {
  error:
    "A key has 1 to 64 letters, digits, dots, hyphens, or underscores, and starts with a letter or a digit.",
});

const LinkSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (link) =>
      /^https:\/\/\S+$/i.test(link) && PartLinkSchema.safeParse(link).success,
    { message: "Must be a complete link that starts with https://." },
  );

const CountSchema = z.number().int().positive().max(MAX_COUNT);

const ColorSchema = z.strictObject({
  hex: HexColorSchema,
  name: TextSchema.optional(),
});

/** The number of each part. A record drops the key `__proto__` silently. */
const ContentsSchema = z
  .unknown()
  .refine(
    (value) => !isJsonRecord(value) || !Object.hasOwn(value, "__proto__"),
    { message: "A key cannot be __proto__.", abort: true },
  )
  .pipe(
    z
      .record(KeySchema, CountSchema)
      .refine((contents) => Object.keys(contents).length > 0, {
        message: "A pack contains one or more parts.",
      }),
  );

const lengthSchema = (units: DisplayUnit) => {
  const toUm = (length: number) =>
    Math.round(length * (units === "in" ? UM_PER_INCH : UM_PER_MM));
  return z
    .number()
    .refine(
      (length) => toUm(length) > 0 && toUm(length) <= IMPORT_LIMITS.length,
      { message: "Must be more than 0 and not more than 10 m." },
    )
    .transform((length) => micrometres(toUm(length)));
};

type Keyed = { readonly key: string };

const listOf = <T extends Keyed>(item: z.ZodType<T>, max: number) =>
  z
    .array(item)
    .max(max)
    .superRefine((items, context) =>
      items.forEach(({ key }, index) => {
        if (items.findIndex((other) => other.key === key) === index) return;
        context.addIssue({
          code: "custom",
          path: [index, "key"],
          message: `The key "${key}" is there two times. Each key is different.`,
        });
      }),
    )
    .readonly();

const systemSchema = (length: ReturnType<typeof lengthSchema>) => {
  const part = z.strictObject({
    key: KeySchema,
    name: TextSchema,
    width: length,
    depth: length,
    height: length,
    /** The real color of the object. */
    color: ColorSchema.optional(),
  });
  const pack = z.strictObject({
    key: KeySchema,
    name: TextSchema,
    contents: ContentsSchema,
  });
  return z
    .strictObject({
      key: KeySchema,
      name: TextSchema,
      link: LinkSchema.optional(),
      sizesFrom: z.enum(["listing", "measured"]),
      parts: listOf(part, IMPORT_LIMITS.partsPerSystem).refine(
        (parts) => parts.length > 0,
        { message: "A system has one or more parts." },
      ),
      packs: listOf(pack, IMPORT_LIMITS.packsPerSystem).optional(),
    })
    .superRefine(({ parts, packs = [] }, context) =>
      packs.forEach(({ contents }, index) =>
        Object.keys(contents)
          .filter((key) => parts.every((item) => item.key !== key))
          .forEach((key) =>
            context.addIssue({
              code: "custom",
              path: ["packs", index, "contents", key],
              message: `The system has no part with the key "${key}".`,
            }),
          ),
      ),
    );
};

const InventoryEntrySchema = z
  .strictObject({
    /** The key of a system in the same document. */
    system: KeySchema,
    pack: KeySchema.optional(),
    part: KeySchema.optional(),
    count: z.number().int().nonnegative().max(MAX_COUNT),
    /** `true`: the user has it. `false`: the user may buy it. */
    have: z.boolean(),
  })
  .refine(({ pack, part }) => (pack === undefined) !== (part === undefined), {
    message: 'Give "pack" or "part", and not both.',
  });

const spaceSchema = (length: ReturnType<typeof lengthSchema>) =>
  z.strictObject({
    group: TextSchema.optional(),
    name: TextSchema,
    kind: SpaceKindSchema.optional(),
    count: z.number().int().positive().max(IMPORT_LIMITS.spaces).optional(),
    /** A later version can add other shapes. */
    outline: z.discriminatedUnion(
      "shape",
      [
        z.strictObject({
          shape: z.literal("rectangle"),
          width: length,
          depth: length,
        }),
      ],
      {
        error: ({ code }) =>
          code === "invalid_union"
            ? 'Version 1 has only the shape "rectangle".'
            : undefined,
      },
    ),
    height: length,
  });

type InventoryNames = {
  readonly systems?: readonly (Keyed & {
    readonly parts: readonly Keyed[];
    readonly packs?: readonly Keyed[];
  })[];
  readonly inventory?: readonly z.infer<typeof InventoryEntrySchema>[];
};

/** The first name in an inventory entry that is not in the document. */
const missingName = (
  systems: NonNullable<InventoryNames["systems"]>,
  { system: key, pack, part }: z.infer<typeof InventoryEntrySchema>,
) => {
  const system = systems.find((item) => item.key === key);
  if (system === undefined) return { field: "system", key } as const;
  const has = (items: readonly Keyed[] = [], name?: string) =>
    name === undefined || items.some((item) => item.key === name);
  if (!has(system.packs, pack)) return { field: "pack", key: pack } as const;
  return has(system.parts, part)
    ? null
    : ({ field: "part", key: part } as const);
};

/** The complete document. Each length becomes micrometres. */
export const importDocumentSchema = (units: DisplayUnit) => {
  const length = lengthSchema(units);
  return z
    .strictObject({
      ...headerShape,
      systems: listOf(systemSchema(length), IMPORT_LIMITS.systems).optional(),
      inventory: z
        .array(InventoryEntrySchema)
        .max(IMPORT_LIMITS.inventoryItems)
        .readonly()
        .optional(),
      spaces: z
        .array(spaceSchema(length))
        .refine(
          (spaces) =>
            spaces.reduce((total, { count = 1 }) => total + count, 0) <=
            IMPORT_LIMITS.spaces,
          {
            message: `Must have not more than ${IMPORT_LIMITS.spaces} spaces.`,
          },
        )
        .readonly()
        .optional(),
    })
    .superRefine(({ systems = [], inventory = [] }, context) =>
      inventory.forEach((entry, index) => {
        const missing = missingName(systems, entry);
        if (missing === null) return;
        context.addIssue({
          code: "custom",
          path: ["inventory", index, missing.field],
          message: `The document has no ${missing.field} with the key "${missing.key}"${missing.field === "system" ? "" : ` in the system "${entry.system}"`}.`,
        });
      }),
    )
    .refine(
      ({ systems = [], inventory = [], spaces = [] }) =>
        systems.length + inventory.length + spaces.length > 0,
      { message: "The document has no systems, inventory, or spaces." },
    );
};

export type ImportDocument = z.infer<ReturnType<typeof importDocumentSchema>>;
