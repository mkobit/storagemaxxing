import { describe, it, expect } from "bun:test";
import { render, screen } from "@testing-library/react";
import { Field } from "./Field";
import { Input } from "./Input";
import { Select } from "./Select";

describe("Field", () => {
  it("wires label htmlFor and hint aria-describedby to child control", () => {
    render(
      <Field label="Drawer name" hint="Visible in sidebar">
        <Input placeholder="Main drawer" />
      </Field>,
    );

    const input = screen.getByLabelText("Drawer name");
    const hint = screen.getByText("Visible in sidebar");
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });

  it("wires error message with role=alert, aria-describedby, and aria-invalid", () => {
    render(
      <Field label="Columns" hint="Positive integer" error="Must be >= 1">
        <Input type="number" />
      </Field>,
    );

    const input = screen.getByLabelText("Columns");
    const hint = screen.getByText("Positive integer");
    const error = screen.getByRole("alert");
    expect(error.textContent).toBe("Must be >= 1");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(
      `${hint.id} ${error.id}`,
    );
  });

  it("supports render-prop children and custom htmlFor", () => {
    render(
      <Field label="System" htmlFor="system-select" error="Required">
        {(controlProps) => (
          <Select {...controlProps} defaultValue="">
            <option value="">Select one</option>
            <option value="gridfinity">Gridfinity</option>
          </Select>
        )}
      </Field>,
    );

    const select = screen.getByLabelText("System");
    expect(select.id).toBe("system-select");
    expect(select.getAttribute("aria-invalid")).toBe("true");
    const error = screen.getByRole("alert");
    expect(select.getAttribute("aria-describedby")).toBe(error.id);
  });

  it("renders visual required indicator without polluting accessible name", () => {
    render(
      <Field label="Depth" required>
        <Input type="number" required />
      </Field>,
    );

    const input = screen.getByRole("spinbutton", { name: "Depth" });
    expect(input).toBeDefined();
    expect(screen.getByText("*").getAttribute("aria-hidden")).toBe("true");
  });
});
