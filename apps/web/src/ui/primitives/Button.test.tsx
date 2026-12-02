import { describe, it, expect, mock } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { Button } from "./Button";

describe("Button", () => {
  it('defaults type to "button" and renders children', () => {
    render(<Button>Save layout</Button>);
    const button = screen.getByRole("button", { name: "Save layout" });
    expect(button.getAttribute("type")).toBe("button");
  });

  it("allows overriding type, variant, size, and className", () => {
    render(
      <Button
        type="submit"
        variant="primary"
        size="sm"
        className="custom-class"
      >
        Submit
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Submit" });
    expect(button.getAttribute("type")).toBe("submit");
    expect(button.className).toContain("custom-class");
  });

  it("sets aria-pressed when active is provided", () => {
    const { rerender } = render(<Button active={false}>Wireframe</Button>);
    const button = screen.getByRole("button", { name: "Wireframe" });
    expect(button.getAttribute("aria-pressed")).toBe("false");

    rerender(<Button active>Wireframe</Button>);
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("omits aria-pressed when neither active nor aria-pressed is provided", () => {
    render(<Button>Action</Button>);
    const button = screen.getByRole("button", { name: "Action" });
    expect(button.hasAttribute("aria-pressed")).toBe(false);
  });

  it("respects disabled state and does not invoke onClick", () => {
    const onClick = mock(() => {});
    render(
      <Button disabled onClick={onClick}>
        Disabled
      </Button>,
    );
    const button = screen.getByRole("button", {
      name: "Disabled",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(0);
  });
});
