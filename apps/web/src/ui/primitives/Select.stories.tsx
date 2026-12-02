import type { Meta, StoryObj } from "@storybook/react-vite";
import { Select } from "./Select";

const meta: Meta<typeof Select> = {
  component: Select,
  args: {
    "aria-label": "Storage system",
    defaultValue: "gridfinity",
    children: (
      <>
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
        <option value="custom">Custom grid</option>
      </>
    ),
  },
};
export default meta;

type Story = StoryObj<typeof Select>;

export const Default: Story = {};

export const Small: Story = {
  args: {
    size: "sm",
  },
};

export const Invalid: Story = {
  args: {
    invalid: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
  render: () => (
    <div style={{ display: "grid", gap: "0.75rem", maxWidth: "20rem" }}>
      <Select aria-label="Default select" defaultValue="gridfinity">
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
      </Select>
      <Select aria-label="Small select" size="sm" defaultValue="schaller">
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
      </Select>
      <Select aria-label="Invalid select" invalid defaultValue="gridfinity">
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
      </Select>
      <Select aria-label="Disabled select" disabled defaultValue="gridfinity">
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
      </Select>
    </div>
  ),
};
