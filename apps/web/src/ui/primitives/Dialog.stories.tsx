import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Field } from "./Field";
import { Input } from "./Input";

const meta: Meta<typeof Dialog> = {
  component: Dialog,
  args: {
    open: true,
    title: "Create storage space",
    onClose: () => {},
    children: (
      <div style={{ display: "grid", gap: "1rem" }}>
        <Field label="Space name" hint="Shown in the workspace header.">
          <Input placeholder="e.g. Hardware drawer" />
        </Field>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.5rem",
          }}
        >
          <Button variant="secondary">Cancel</Button>
          <Button variant="primary">Create</Button>
        </div>
      </div>
    ),
  },
};
export default meta;

type Story = StoryObj<typeof Dialog>;

export const Default: Story = {};

export const Small: Story = {
  args: {
    size: "sm",
    title: "Delete space?",
    children: (
      <div style={{ display: "grid", gap: "1rem" }}>
        <p style={{ margin: 0 }}>
          This removes the space and all placed bins from your local layout.
        </p>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.5rem",
          }}
        >
          <Button variant="secondary">Keep space</Button>
          <Button variant="danger">Delete</Button>
        </div>
      </div>
    ),
  },
};

export const Large: Story = {
  args: {
    size: "lg",
    title: "Layout export preview",
  },
};

export const InteractiveTrigger: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant="primary" onClick={() => setOpen(true)}>
          Open dialog
        </Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Interactive dialog"
        >
          <div style={{ display: "grid", gap: "1rem" }}>
            <p style={{ margin: 0 }}>
              Press Escape, click outside, or use the close button to dismiss.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </Dialog>
      </>
    );
  },
};

export const DarkTheme: Story = {
  globals: {
    theme: "dark",
  },
};
