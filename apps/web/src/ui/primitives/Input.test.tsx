import { describe, it, expect } from "bun:test";
import { render, screen } from "@testing-library/react";
import { Input } from "./Input";

describe("Input", () => {
  it('defaults type to "text" and merges custom className', () => {
    render(<Input aria-label="Space name" className="custom-input" />);
    const input = screen.getByRole("textbox", {
      name: "Space name",
    }) as HTMLInputElement;
    expect(input.type).toBe("text");
    expect(input.className).toContain("custom-input");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });

  it("sets aria-invalid when invalid is true", () => {
    render(<Input aria-label="Width" invalid />);
    const input = screen.getByRole("textbox", { name: "Width" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("respects explicit aria-invalid over invalid prop", () => {
    render(<Input aria-label="Width" invalid aria-invalid={false} />);
    const input = screen.getByRole("textbox", { name: "Width" });
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  it("supports disabled, readOnly, and numeric type", () => {
    const { rerender } = render(
      <Input aria-label="Count" type="number" disabled />,
    );
    const input = screen.getByRole("spinbutton", {
      name: "Count",
    }) as HTMLInputElement;
    expect(input.disabled).toBe(true);

    rerender(<Input aria-label="Count" type="number" readOnly />);
    expect(input.readOnly).toBe(true);
  });
});
