import { describe, it, expect, mock, spyOn } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { Dialog } from "./Dialog";

function withMockedDialog(run: () => void): void {
  const showModalSpy = spyOn(
    HTMLDialogElement.prototype,
    "showModal",
  ).mockImplementation(function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  const closeSpy = spyOn(
    HTMLDialogElement.prototype,
    "close",
  ).mockImplementation(function close(
    this: HTMLDialogElement,
    returnValue?: string,
  ) {
    if (returnValue !== undefined) {
      Reflect.set(this, "returnValue", returnValue);
    }
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  });

  try {
    run();
  } finally {
    showModalSpy.mockRestore();
    closeSpy.mockRestore();
  }
}

describe("Dialog", () => {
  it("calls showModal when open is true and wires aria-labelledby to the title", () => {
    withMockedDialog(() => {
      const onClose = mock(() => {});
      render(
        <Dialog open onClose={onClose} title="Create space">
          <p>Dialog body</p>
        </Dialog>,
      );

      const dialog = screen.getByRole("dialog", { name: "Create space" });
      expect(dialog.tagName).toBe("DIALOG");
      expect(dialog.hasAttribute("open")).toBe(true);
      expect(dialog.getAttribute("closedby")).toBe("any");
      expect(dialog.hasAttribute("aria-modal")).toBe(false);
      expect(dialog.hasAttribute("role")).toBe(false);
    });
  });

  it("closes via close IconButton and resets returnValue", () => {
    withMockedDialog(() => {
      const onClose = mock(() => {});
      render(
        <Dialog open onClose={onClose} title="Confirm action">
          <p>Body</p>
        </Dialog>,
      );

      const dialog = screen.getByRole("dialog", {
        name: "Confirm action",
      }) as HTMLDialogElement;
      Reflect.set(dialog, "returnValue", "stale");

      fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
      expect(dialog.hasAttribute("open")).toBe(false);
      expect(dialog.returnValue).toBe("");
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("closes when open transitions from true to false", () => {
    withMockedDialog(() => {
      const onClose = mock(() => {});
      const { rerender } = render(
        <Dialog open onClose={onClose} title="Edit layout">
          <p>Body</p>
        </Dialog>,
      );

      const dialog = screen.getByRole("dialog", { name: "Edit layout" });
      expect(dialog.hasAttribute("open")).toBe(true);

      rerender(
        <Dialog open={false} onClose={onClose} title="Edit layout">
          <p>Body</p>
        </Dialog>,
      );
      expect(dialog.hasAttribute("open")).toBe(false);
    });
  });
});
