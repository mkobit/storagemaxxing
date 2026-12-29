import { describe, expect, test } from "bun:test";
import { groupId, partId } from "@storagemaxxing/domain/Ids";
import { deflateSync, strToU8 } from "fflate";
import {
  decodeSharePayload,
  encodeSharePayload,
  type ShareDecodeError,
} from "../src/ShareLink";
import { chestProject } from "./fixtures";

const encode = (plan: ReturnType<typeof chestProject>): string => {
  const result = encodeSharePayload(plan);
  if (!result.ok) throw new Error(result.error);
  return result.payload;
};

const payloadOf = (text: string): string =>
  `1.${Buffer.from(deflateSync(strToU8(text))).toString("base64url")}`;

describe("share payload", () => {
  test("round-trips the plan", () => {
    const plan = chestProject();
    expect(decodeSharePayload(encode(plan))).toEqual({ ok: true, plan });
  });

  test("round-trips a replaced part link", () => {
    const plan = {
      ...chestProject(),
      partLinks: { [partId("schaller-1x2")]: "https://example.com/bin" },
    };
    expect(decodeSharePayload(encode(plan))).toEqual({ ok: true, plan });
  });

  test("round-trips a space that has no group", () => {
    const plan = {
      ...chestProject(),
      spaces: chestProject().spaces.map(
        ({ groupId: group, ...space }, index) =>
          index === 0 ? space : { ...space, groupId: group },
      ),
    };
    const decoded = decodeSharePayload(encode(plan));
    expect(decoded).toEqual({ ok: true, plan });
    expect(decoded.ok && decoded.plan.spaces[0]).not.toHaveProperty("groupId");
  });

  test("round-trips non-ASCII names", () => {
    const plan = chestProject("home", "Werkstatt Ø 工具 🧰 \ud800", 1);
    const decoded = decodeSharePayload(encode(plan));
    expect(decoded.ok && decoded.plan.name).toBe(plan.name);
  });

  test("is URL-safe and versioned", () => {
    expect(encode(chestProject())).toMatch(/^1\.[A-Za-z0-9_-]+$/);
  });

  test("does not depend on property order", () => {
    const plan = chestProject();
    const reversed = {
      partLooks: plan.partLooks,
      inventory: plan.inventory,
      importedSystems: plan.importedSystems,
      rules: plan.rules,
      partLinks: plan.partLinks,
      spaces: plan.spaces,
      spaceTypes: plan.spaceTypes,
      groups: plan.groups,
      displayUnit: plan.displayUnit,
      name: plan.name,
      id: plan.id,
    };
    expect(encode(reversed)).toBe(encode(plan));
  });

  test("carries no events", () => {
    const payload = encode(chestProject());
    const text = Buffer.from(
      Bun.inflateSync(Buffer.from(payload.slice(2), "base64url")),
    ).toString();
    expect(Object.keys(JSON.parse(text))).toEqual(["plan", "schemaVersion"]);
  });

  test("a realistic chest stays short", () => {
    expect(encode(chestProject()).length).toBeLessThan(4_000);
  });
});

describe("untrusted payload", () => {
  const valid = encode(chestProject());

  const cases: readonly (readonly [string, string, ShareDecodeError])[] = [
    ["an empty string", "", "invalid-encoding"],
    ["no version", "abc", "invalid-encoding"],
    ["characters outside the alphabet", "1.ab+/=", "invalid-encoding"],
    ["an impossible base64 length", "1.abcde", "invalid-encoding"],
    ["bytes that are not compressed data", "1._____w", "invalid-encoding"],
    ["a truncated link", valid.slice(0, valid.length / 2), "invalid-encoding"],
    ["a newer format", `2.${valid.slice(2)}`, "newer-version"],
    ["a newer plan schema", payloadOf('{"schemaVersion":2}'), "newer-version"],
    ["text that is not JSON", payloadOf("nope"), "invalid-json"],
    ["a JSON list", payloadOf("[]"), "invalid-document"],
    ["no plan", payloadOf('{"schemaVersion":1}'), "invalid-plan"],
    ["a payload over the input limit", `1.${"A".repeat(65_536)}`, "too-large"],
    [
      "a decompression bomb",
      payloadOf(" ".repeat(20 * 1024 * 1024)),
      "too-large",
    ],
  ];

  test.each(cases)("rejects %s", (_label, payload, error) => {
    expect(decodeSharePayload(payload)).toEqual({ ok: false, error });
  });

  const broken = { ...chestProject("home", "Home", 1), groups: [] };
  const inconsistent = {
    ok: false,
    error: "inconsistent-plan",
    issues: broken.spaces.map((space) => ({
      kind: "missing-group",
      spaceId: space.id,
      groupId: groupId("chest"),
    })),
  };

  test("returns the issues of an inconsistent plan", () => {
    const payload = payloadOf(
      JSON.stringify({ schemaVersion: 1, plan: broken }),
    );
    expect<unknown>(decodeSharePayload(payload)).toEqual(inconsistent);
  });

  test("does not make a link for an inconsistent plan", () => {
    expect<unknown>(encodeSharePayload(broken)).toEqual(inconsistent);
  });

  test("rejects a part link that is not http", () => {
    const plan = {
      ...chestProject(),
      partLinks: { bin: "javascript:alert(1)" },
    };
    const payload = payloadOf(JSON.stringify({ schemaVersion: 1, plan }));
    expect(decodeSharePayload(payload)).toEqual({
      ok: false,
      error: "invalid-plan",
    });
  });

  test("does not make a link that it would refuse to read", () => {
    const plan = chestProject("home", "x".repeat(2 * 1024 * 1024), 0);
    expect<unknown>(encodeSharePayload(plan)).toEqual({
      ok: false,
      error: "too-large",
    });
  });

  test("does not make a link for an invalid plan", () => {
    expect<unknown>(encodeSharePayload(chestProject("home", "ok", 0))).toEqual(
      expect.objectContaining({ ok: true }),
    );
    expect<unknown>(
      encodeSharePayload({ ...chestProject(), name: "" }),
    ).toEqual({ ok: false, error: "invalid-plan" });
  });
});
