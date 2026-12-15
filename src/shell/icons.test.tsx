import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import * as icons from "@/shell/icons";
import { MAGE_ICONS } from "@/shell/mageIcons.generated";

describe("icons", () => {
  it("renders Mage icons as inline SVG", () => {
    const { container } = render(<icons.X size={20} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("20");
    expect(svg?.querySelector("path")).not.toBeNull();
  });

  it("Bookmark switches between outline and solid", () => {
    const outline = render(<icons.Bookmark />).container.innerHTML;
    const solid = render(<icons.Bookmark filled />).container.innerHTML;
    expect(outline).not.toBe(solid);
    expect(outline).toContain("stroke");
  });

  it("every Mage icon the UI maps exists in the generated data", () => {
    for (const name of ["multiply", "bookmark", "bookmark-fill", "notification-bell", "stop"]) {
      expect(MAGE_ICONS[name], name).toBeDefined();
    }
  });

  it("strokeWidth overrides the icon's own", () => {
    const { container } = render(<icons.Plus strokeWidth={3} />);
    expect(container.innerHTML).toContain('stroke-width="3"');
  });
});
