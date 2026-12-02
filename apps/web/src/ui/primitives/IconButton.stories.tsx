import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "./IconButton";

const PlusIcon = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
  >
    <path d="M8 3.5v9M3.5 8h9" />
  </svg>
);

const meta: Meta<typeof IconButton> = {
  component: IconButton,
  args: {
    "aria-label": "Add item",
    children: <PlusIcon />,
  },
};
export default meta;

type Story = StoryObj<typeof IconButton>;

export const Secondary: Story = {
  args: {
    variant: "secondary",
  },
};

export const Ghost: Story = {
  args: {
    variant: "ghost",
  },
};

export const Primary: Story = {
  args: {
    variant: "primary",
  },
};

export const Small: Story = {
  args: {
    variant: "secondary",
    size: "sm",
  },
};

export const Disabled: Story = {
  args: {
    variant: "secondary",
    disabled: true,
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
  render: () => (
    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
      <IconButton aria-label="Add primary" variant="primary">
        <PlusIcon />
      </IconButton>
      <IconButton aria-label="Add secondary" variant="secondary">
        <PlusIcon />
      </IconButton>
      <IconButton aria-label="Add ghost" variant="ghost">
        <PlusIcon />
      </IconButton>
      <IconButton aria-label="Add small" variant="secondary" size="sm">
        <PlusIcon />
      </IconButton>
      <IconButton aria-label="Add disabled" variant="secondary" disabled>
        <PlusIcon />
      </IconButton>
    </div>
  ),
};
