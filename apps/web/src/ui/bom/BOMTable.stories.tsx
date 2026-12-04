import type { Meta, StoryObj } from "@storybook/react-vite";
import { BinSpecIdSchema, type BOM } from "@storagemaxxing/assembly/BaseTypes";
import { BOMTable } from "./BOMTable";

const emptyBOM: BOM = {
  items: [],
  total: { kind: "exact", amount: 0 },
};

const mixedBinsAndAccessoriesBOM: BOM = {
  items: [
    {
      binId: BinSpecIdSchema.parse("gridfinity-1x1x2"),
      quantity: 4,
      price: { kind: "exact", unitPrice: 1.5, lineTotal: 6.0 },
    },
    {
      binId: BinSpecIdSchema.parse("gridfinity-hook-1x1"),
      quantity: 2,
      price: { kind: "exact", unitPrice: 0, lineTotal: 0 },
    },
  ],
  total: { kind: "exact", amount: 6.0 },
};

const multiSpaceAggregateBOM: BOM = {
  items: [
    {
      binId: BinSpecIdSchema.parse("gridfinity-1x1x2"),
      quantity: 8,
      price: { kind: "exact", unitPrice: 1.5, lineTotal: 12.0 },
    },
    {
      binId: BinSpecIdSchema.parse("gridfinity-1x2x2"),
      quantity: 4,
      price: { kind: "exact", unitPrice: 1.625, lineTotal: 6.5 },
    },
    {
      binId: BinSpecIdSchema.parse("gridfinity-hook-1x1"),
      quantity: 3,
      price: { kind: "exact", unitPrice: 0, lineTotal: 0 },
    },
  ],
  total: { kind: "exact", amount: 18.5 },
};

const approximatePriceBOM: BOM = {
  items: [
    {
      binId: BinSpecIdSchema.parse("gridfinity-1x1x2"),
      quantity: 2,
      price: { kind: "exact", unitPrice: 1.5, lineTotal: 3.0 },
    },
    {
      binId: BinSpecIdSchema.parse("custom-unknown-spec"),
      quantity: 1,
      price: { kind: "unknown" },
    },
  ],
  total: {
    kind: "incomplete",
    knownSubtotal: 3.0,
    unknownItemCount: 1,
    hasEstimatedPrices: false,
  },
};

const meta: Meta<typeof BOMTable> = {
  component: BOMTable,
  args: {
    bom: mixedBinsAndAccessoriesBOM,
  },
};
export default meta;

type Story = StoryObj<typeof BOMTable>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    bom: emptyBOM,
  },
};

export const MixedBinsAndAccessories: Story = {
  args: {
    bom: mixedBinsAndAccessoriesBOM,
  },
};

export const MultiSpaceAggregate: Story = {
  args: {
    bom: multiSpaceAggregateBOM,
  },
};

export const ApproximatePrice: Story = {
  args: {
    bom: approximatePriceBOM,
  },
};
