import type { Meta, StoryObj } from "@storybook/react-vite";
import { Panel } from "./Panel";

const meta: Meta<typeof Panel> = {
  component: Panel,
  args: {
    children: "Panel surface content",
  },
};
export default meta;

type Story = StoryObj<typeof Panel>;

export const Default: Story = {
  args: {
    variant: "panel",
    padding: "md",
  },
};

export const Raised: Story = {
  args: {
    variant: "raised",
    padding: "md",
  },
};

export const Sunken: Story = {
  args: {
    variant: "sunken",
    padding: "md",
  },
};

export const Glass: Story = {
  args: {
    variant: "glass",
    padding: "lg",
  },
};

export const PaddingNone: Story = {
  args: {
    variant: "panel",
    padding: "none",
  },
};

export const SemanticAside: Story = {
  args: {
    as: "aside",
    "aria-label": "Inspector sidebar",
    variant: "panel",
    padding: "md",
    children: "Aside landmark panel",
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
  render: () => (
    <div style={{ display: "grid", gap: "0.75rem" }}>
      <Panel variant="panel" padding="sm">
        Panel surface
      </Panel>
      <Panel variant="raised" padding="md">
        Raised surface
      </Panel>
      <Panel variant="sunken" padding="md">
        Sunken surface
      </Panel>
      <Panel variant="glass" padding="lg">
        Glass surface
      </Panel>
    </div>
  ),
};
