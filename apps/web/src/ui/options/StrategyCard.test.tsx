import { describe, it, expect } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  createPackingMetrics,
  createPackingResult,
} from "@storagemaxxing/assembly/PackingResult";
import { createPlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import { createPoint3D } from "@storagemaxxing/geometry/Point3D";
import { StrategyCard } from "./StrategyCard";

describe("StrategyCard", () => {
  it("resolves catalog bin names in View Layout and falls back to raw binId for unknown bins", () => {
    render(
      <StrategyCard
        system="gridfinity"
        resolution={{
          kind: "resolved",
          result: createPackingResult(
            [],
            createPackingMetrics(
              {
                "gridfinity-1x1x2": 3,
                "gridfinity-hook-1x1": 2,
                "custom-unknown-bin": 1,
              },
              0.75,
              [],
            ),
            "valid",
          ),
          unresolvedBinIds: [],
        }}
        isBestUtilization={false}
        isBestBinCount={false}
        isBestSkuCount={false}
        onSelectAndCustomize={() => {}}
      />,
    );

    fireEvent.click(screen.getByTestId("view-layout"));

    expect(screen.getByText("Gridfinity 1x1x2 × 3")).toBeTruthy();
    expect(screen.getByText("Gridfinity Hook Plate 1x1 × 2")).toBeTruthy();
    expect(screen.getByText("custom-unknown-bin × 1")).toBeTruthy();
    expect(screen.queryByText("gridfinity-1x1x2 × 3")).toBeNull();
    expect(screen.queryByText("gridfinity-hook-1x1 × 2")).toBeNull();
  });

  it("renders a compact 2D SVG layout thumbnail for placedBins", () => {
    render(
      <StrategyCard
        system="gridfinity"
        resolution={{
          kind: "resolved",
          result: createPackingResult(
            [
              createPlacedBin("gridfinity-2x2x2", createPoint3D(0, 0, 0)),
              createPlacedBin("gridfinity-hook-1x1", createPoint3D(3.31, 0, 0)),
              createPlacedBin("unknown-bin", createPoint3D(5, 0, 0)),
            ],
            createPackingMetrics(
              { "gridfinity-2x2x2": 1, "gridfinity-hook-1x1": 1 },
              0.68,
              [],
            ),
            "valid",
          ),
          unresolvedBinIds: [],
        }}
        isBestUtilization={false}
        isBestBinCount={false}
        isBestSkuCount={false}
        onSelectAndCustomize={() => {}}
      />,
    );

    const preview = screen.getByTestId("strategy-layout-preview");
    expect(preview.tagName.toLowerCase()).toBe("svg");
    expect(preview.getAttribute("role")).toBe("img");
    expect(preview.getAttribute("aria-label")).toBe(
      "Gridfinity layout preview",
    );

    // A bin is a rectangle that has its size as the title.
    const rects = [...preview.querySelectorAll("rect")].filter((rect) =>
      rect.querySelector("title"),
    );
    expect(rects.map((rect) => rect.textContent)).toEqual(["2×2", "1×1"]);
    expect(rects[0]?.getAttribute("stroke-dasharray")).toBeNull();
    expect(rects[1]?.getAttribute("stroke-dasharray")).toBe("3 2");
  });

  it("omits the layout thumbnail when placedBins is empty or resolution is none", () => {
    const { rerender } = render(
      <StrategyCard
        system="schaller"
        resolution={{
          kind: "resolved",
          result: createPackingResult(
            [],
            createPackingMetrics({}, 0, []),
            "valid",
          ),
          unresolvedBinIds: [],
        }}
        isBestUtilization={false}
        isBestBinCount={false}
        isBestSkuCount={false}
        onSelectAndCustomize={() => {}}
      />,
    );

    expect(screen.queryByTestId("strategy-layout-preview")).toBeNull();

    rerender(
      <StrategyCard
        system="schaller"
        resolution={{ kind: "none" }}
        isBestUtilization={false}
        isBestBinCount={false}
        isBestSkuCount={false}
        onSelectAndCustomize={() => {}}
      />,
    );

    expect(screen.queryByTestId("strategy-layout-preview")).toBeNull();
  });
});
