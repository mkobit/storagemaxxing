import { describe, it, expect } from "bun:test";
import { render, screen } from "@testing-library/react";
import { Panel } from "./Panel";

describe("Panel", () => {
  it("renders a div by default with children", () => {
    render(<Panel data-testid="panel">Panel body</Panel>);
    const panel = screen.getByTestId("panel");
    expect(panel.tagName).toBe("DIV");
    expect(panel.textContent).toBe("Panel body");
  });

  it("supports semantic section and aside elements", () => {
    const { rerender } = render(
      <Panel as="section" data-testid="panel">
        Section content
      </Panel>,
    );
    expect(screen.getByTestId("panel").tagName).toBe("SECTION");

    rerender(
      <Panel as="aside" aria-label="Sidebar" data-testid="panel">
        Aside content
      </Panel>,
    );
    const aside = screen.getByTestId("panel");
    expect(aside.tagName).toBe("ASIDE");
    expect(aside.getAttribute("aria-label")).toBe("Sidebar");
  });

  it("merges custom className with variant and padding classes", () => {
    render(
      <Panel
        variant="glass"
        padding="lg"
        className="custom-panel"
        data-testid="panel"
      >
        Glass content
      </Panel>,
    );
    expect(screen.getByTestId("panel").className).toContain("custom-panel");
  });
});
