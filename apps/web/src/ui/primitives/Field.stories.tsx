import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field } from "./Field";
import { Input } from "./Input";
import { Select } from "./Select";

const meta: Meta<typeof Field> = {
  component: Field,
  args: {
    label: "Space name",
    hint: "Use a descriptive name for this drawer or shelf.",
    children: <Input placeholder="e.g. Hardware drawer" />,
  },
};
export default meta;

type Story = StoryObj<typeof Field>;

export const Default: Story = {};

export const Required: Story = {
  args: {
    label: "Columns",
    required: true,
    hint: "Between 1 and 64 grid units.",
    children: <Input type="number" defaultValue="24" required />,
  },
};

export const WithError: Story = {
  args: {
    label: "Columns",
    required: true,
    hint: "Between 1 and 64 grid units.",
    error: "Enter a whole number between 1 and 64.",
    children: <Input type="number" defaultValue="0" required />,
  },
};

export const WithSelect: Story = {
  args: {
    label: "Storage system",
    hint: "Determines grid pitch and bin catalog.",
    children: (
      <Select defaultValue="gridfinity">
        <option value="gridfinity">Gridfinity (42mm)</option>
        <option value="schaller">Schaller bins</option>
      </Select>
    ),
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
  render: () => (
    <div style={{ display: "grid", gap: "1rem", maxWidth: "22rem" }}>
      <Field label="Space name" hint="Shown in the workspace header.">
        <Input placeholder="e.g. Electronics bench" />
      </Field>
      <Field
        label="Columns"
        required
        error="Must be at least 1."
        hint="Gridfinity 42mm units."
      >
        <Input type="number" defaultValue="0" required />
      </Field>
      <Field label="Storage system">
        <Select defaultValue="schaller">
          <option value="gridfinity">Gridfinity (42mm)</option>
          <option value="schaller">Schaller bins</option>
        </Select>
      </Field>
    </div>
  ),
};
