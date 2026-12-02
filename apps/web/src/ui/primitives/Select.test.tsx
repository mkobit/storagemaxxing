import { describe, it, expect, mock } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { Select } from "./Select";

describe("Select", () => {
  it("renders options and merges custom className", () => {
    render(
      <Select
        aria-label="System"
        defaultValue="schaller"
        className="custom-select"
      >
        <option value="gridfinity">Gridfinity</option>
        <option value="schaller">Schaller</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", {
      name: "System",
    }) as HTMLSelectElement;
    expect(select.value).toBe("schaller");
    expect(select.className).toContain("custom-select");
    expect(select.hasAttribute("aria-invalid")).toBe(false);
  });

  it("sets aria-invalid when invalid is true", () => {
    render(
      <Select aria-label="System" invalid>
        <option value="">Choose one</option>
        <option value="gridfinity">Gridfinity</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", { name: "System" });
    expect(select.getAttribute("aria-invalid")).toBe("true");
  });

  it("supports disabled state and onChange", () => {
    const onChange = mock(() => {});
    const { rerender } = render(
      <Select aria-label="System" defaultValue="gridfinity" onChange={onChange}>
        <option value="gridfinity">Gridfinity</option>
        <option value="schaller">Schaller</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", {
      name: "System",
    }) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "schaller" } });
    expect(onChange).toHaveBeenCalledTimes(1);

    rerender(
      <Select aria-label="System" disabled>
        <option value="gridfinity">Gridfinity</option>
      </Select>,
    );
    expect(select.disabled).toBe(true);
  });
});
