import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./Input";

const meta: Meta<typeof Input> = {
  component: Input,
  args: {
    "aria-label": "Drawer label",
    placeholder: "e.g. Hardware drawer",
  },
};
export default meta;

type Story = StoryObj<typeof Input>;

export const Default: Story = {};

export const Small: Story = {
  args: {
    size: "sm",
    defaultValue: "24",
  },
};

export const Invalid: Story = {
  args: {
    invalid: true,
    defaultValue: "-5",
  },
};

export const ReadOnly: Story = {
  args: {
    readOnly: true,
    defaultValue: "Gridfinity 42mm",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: "Locked value",
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
  render: () => (
    <div style={{ display: "grid", gap: "0.75rem", maxWidth: "20rem" }}>
      <Input aria-label="Default input" placeholder="Default" />
      <Input aria-label="Small input" size="sm" defaultValue="Small" />
      <Input aria-label="Invalid input" invalid defaultValue="Invalid" />
      <Input aria-label="Read-only input" readOnly defaultValue="Read-only" />
      <Input aria-label="Disabled input" disabled defaultValue="Disabled" />
    </div>
  ),
};
