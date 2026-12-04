import type { Meta, StoryObj } from "@storybook/react-vite";
import { BinSpecIdSchema, type BOM } from "@storagemaxxing/assembly/BaseTypes";
import { resolveSpecPrice } from "@storagemaxxing/assembly/bom";
import { ALL_BINS } from "@storagemaxxing/catalog/lookup";
import { BOMHeader } from "./BOMHeader";

const [firstBin] = ALL_BINS;
const firstBinPrice = resolveSpecPrice(firstBin, 2);

const withItems: BOM = {
  items: [
    {
      binId: BinSpecIdSchema.parse(firstBin.id),
      quantity: 2,
      price: firstBinPrice,
    },
  ],
  total:
    firstBinPrice.kind === "unknown"
      ? {
          kind: "incomplete",
          knownSubtotal: 0,
          unknownItemCount: 1,
          hasEstimatedPrices: false,
        }
      : { kind: firstBinPrice.kind, amount: firstBinPrice.lineTotal },
};

const empty: BOM = {
  items: [],
  total: { kind: "exact", amount: 0 },
};

const meta: Meta<typeof BOMHeader> = {
  component: BOMHeader,
  args: {
    bom: withItems,
  },
};
export default meta;

type Story = StoryObj<typeof BOMHeader>;

export const Default: Story = {};

export const EmptyDownloadDisabled: Story = {
  args: {
    bom: empty,
  },
};
