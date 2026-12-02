import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { useStore } from "@storagemaxxing/store/useStore";
import { CreateSpaceFormPanel } from "./CreateSpaceFormPanel";

const meta: Meta<typeof CreateSpaceFormPanel> = {
  component: CreateSpaceFormPanel,
  args: {
    defaultOpen: true,
  },
  decorators: [
    (Story) => {
      useStore.setState({
        spaces: [],
        activeSpaceId: null,
        templatesById: {},
        constraintsBySpace: {},
      });
      return <Story />;
    },
  ],
};
export default meta;

type Story = StoryObj<typeof CreateSpaceFormPanel>;

export const Blank: Story = {};

export const FilledValid: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const nameInput = await canvas.findByLabelText("Space name");
    await userEvent.type(nameInput, "Workshop drawer");
    await userEvent.type(canvas.getByLabelText("Width (in)"), "15 3/4");
    await userEvent.type(canvas.getByLabelText("Depth (in)"), "18 1/2");
    await userEvent.type(canvas.getByLabelText("Height (in)"), "4");

    await expect(nameInput).toHaveValue("Workshop drawer");
    await expect(canvas.getByLabelText("Width (in)")).toHaveValue("15 3/4");
    await expect(canvas.getByLabelText("Depth (in)")).toHaveValue("18 1/2");
    await expect(canvas.getByLabelText("Height (in)")).toHaveValue("4");
    await expect(canvas.queryByTestId("create-space-error")).toBeNull();
  },
};

export const ValidationErrorEmpty: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const submitButton = await canvas.findByRole("button", {
      name: "Create space",
    });

    await userEvent.click(submitButton);

    const error = canvas.getByTestId("create-space-error");
    await expect(error).toBeInTheDocument();
  },
};

export const ValidationErrorInvalidNumber: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const submitButton = await canvas.findByRole("button", {
      name: "Create space",
    });

    await userEvent.type(
      canvas.getByLabelText("Space name"),
      "Workshop drawer",
    );
    await userEvent.type(canvas.getByLabelText("Width (in)"), "abc");
    await userEvent.type(canvas.getByLabelText("Depth (in)"), "4");
    await userEvent.type(canvas.getByLabelText("Height (in)"), "2");
    await userEvent.click(submitButton);

    const error = canvas.getByTestId("create-space-error");
    await expect(error).toBeInTheDocument();
  },
};
