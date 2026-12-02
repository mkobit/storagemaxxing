import { describe, it, expect, mock } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it('renders a button with the required aria-label and defaults type to "button"', () => {
    render(
      <IconButton aria-label="Zoom in">
        <span aria-hidden="true">+</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Zoom in" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.getAttribute("aria-label")).toBe("Zoom in");
  });

  it("supports variant, size, and custom className", () => {
    render(
      <IconButton
        aria-label="Close"
        variant="ghost"
        size="sm"
        className="extra-icon-class"
      >
        <span aria-hidden="true">×</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Close" });
    expect(button.className).toContain("extra-icon-class");
  });

  it("respects disabled state and does not fire onClick", () => {
    const onClick = mock(() => {});
    render(
      <IconButton aria-label="Fit view" disabled onClick={onClick}>
        <span aria-hidden="true">⊡</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", {
      name: "Fit view",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(0);
  });
});
