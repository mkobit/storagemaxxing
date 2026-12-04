import type { Meta, StoryObj } from "@storybook/react-vite";
import { BOMSummary } from "./BOMSummary";

const meta: Meta<typeof BOMSummary> = {
  component: BOMSummary,
  args: {
    total: { kind: "exact", amount: 42.5 },
    itemCount: 3,
  },
};
export default meta;

type Story = StoryObj<typeof BOMSummary>;

export const Default: Story = {};

export const ApproximatePrice: Story = {
  args: {
    total: { kind: "estimated", amount: 42.5 },
  },
};

export const IncompleteSubtotal: Story = {
  args: {
    total: {
      kind: "incomplete",
      knownSubtotal: 24.0,
      unknownItemCount: 1,
      hasEstimatedPrices: false,
    },
  },
};

export const EmptyRendersNothing: Story = {
  args: {
    itemCount: 0,
  },
};
