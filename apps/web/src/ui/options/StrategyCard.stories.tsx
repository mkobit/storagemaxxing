import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  createPackingMetrics,
  createPackingResult,
} from "@storagemaxxing/assembly/PackingResult";
import { createPlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { createPoint3D } from "@storagemaxxing/geometry/Point3D";
import type { LayoutResolution } from "@storagemaxxing/store/layoutSelectors";
import { StrategyCard } from "./StrategyCard";

const resolvedFixture: LayoutResolution = {
  kind: "resolved",
  result: createPackingResult(
    [
      createPlacedBin("gridfinity-2x2x2", createPoint3D(0, 0, 0)),
      createPlacedBin("gridfinity-2x2x2", createPoint3D(3.31, 0, 0)),
      createPlacedBin("gridfinity-1x2x2", createPoint3D(6.62, 0, 0)),
      createPlacedBin("gridfinity-1x2x2", createPoint3D(8.27, 0, 0)),
      createPlacedBin("gridfinity-hook-1x1", createPoint3D(0, 0, 3.31)),
    ],
    createPackingMetrics(
      {
        "gridfinity-2x2x2": 2,
        "gridfinity-1x2x2": 2,
        "gridfinity-hook-1x1": 1,
      },
      0.82,
      [],
    ),
    "valid",
  ),
  unresolvedBinIds: [],
};

const meta: Meta<typeof StrategyCard> = {
  component: StrategyCard,
  args: {
    system: "gridfinity",
    resolution: resolvedFixture,
    isBestUtilization: false,
    isBestBinCount: false,
    isBestSkuCount: false,
    onSelectAndCustomize: () => {},
  },
};
export default meta;

type Story = StoryObj<typeof StrategyCard>;

export const Default: Story = {};

export const BestInEveryMetric: Story = {
  args: {
    isBestUtilization: true,
    isBestBinCount: true,
    isBestSkuCount: true,
  },
};

export const Empty: Story = {
  args: {
    resolution: {
      kind: "resolved",
      result: createPackingResult([], createPackingMetrics({}, 0, []), "valid"),
      unresolvedBinIds: [],
    },
  },
};

export const UnfilledSpace: Story = {
  args: {
    template: createSpaceTemplate(
      "drawer",
      createDimensions3D(14, 10, 2),
      "top",
    ),
  },
};
