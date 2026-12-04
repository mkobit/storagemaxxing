import { describe, it, expect } from "bun:test";
import {
  buildShareableUrl,
  extractActiveSpaceSketch,
  parseSketchFromUrl,
} from "./SketchSerialization";
import { SpaceInstanceSchema } from "@storagemaxxing/assembly/SpaceInstance";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";

describe("SketchSerialization URL helpers", () => {
  it("encodes only the active space and restores it from the shareable URL", () => {
    const template1 = createSpaceTemplate(
      "template-1",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const template2 = createSpaceTemplate(
      "template-2",
      createDimensions3D(8, 4, 2),
      "top",
    );
    const constraint1 = createSpaceConstraint("gridfinity-1x1x2", 1, 2, 5);
    const constraint2 = createSpaceConstraint("gridfinity-2x2x2", 1, 1, 5);
    const space1 = SpaceInstanceSchema.parse({
      id: "space-1",
      templateId: template1.id,
      name: "Primary drawer — 6×6",
      count: 1,
      constraints: { "gridfinity-1x1x2": constraint1 },
    });
    const space2 = SpaceInstanceSchema.parse({
      id: "space-2",
      templateId: template2.id,
      name: "Secondary drawer",
      count: 1,
      constraints: { "gridfinity-2x2x2": constraint2 },
    });

    const state = {
      spaces: [space1, space2],
      activeSpaceId: space1.id,
      templatesById: {
        [template1.id]: template1,
        [template2.id]: template2,
      },
      constraintsBySpace: {
        [template1.id]: [constraint1],
        [template2.id]: [constraint2],
      },
    };

    const extracted = extractActiveSpaceSketch(state);
    expect(extracted?.spaces.map((s) => s.id)).toEqual([space1.id]);
    expect(Object.keys(extracted?.templatesById ?? {})).toEqual([template1.id]);

    const shareUrl = buildShareableUrl("https://storagemaxxing.dev/", state);
    expect(shareUrl).toBeTruthy();
    expect(shareUrl?.startsWith("https://storagemaxxing.dev/#sketch=")).toBe(
      true,
    );

    const restored = parseSketchFromUrl(shareUrl ?? "");
    expect(restored).toEqual({
      spaces: [space1],
      activeSpaceId: space1.id,
      templatesById: { [template1.id]: template1 },
      constraintsBySpace: { [template1.id]: [constraint1] },
    });
  });

  it("returns null when no active space exists or URL sketch data is invalid", () => {
    expect(
      buildShareableUrl("https://storagemaxxing.dev/", {
        spaces: [],
        activeSpaceId: null,
        templatesById: {},
        constraintsBySpace: {},
      }),
    ).toBeNull();
    expect(parseSketchFromUrl("https://storagemaxxing.dev/")).toBeNull();
    expect(
      parseSketchFromUrl(
        "https://storagemaxxing.dev/#sketch=not-valid-base64!",
      ),
    ).toBeNull();
  });
});
