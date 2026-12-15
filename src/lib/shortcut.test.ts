import { describe, expect, it } from "vitest";
import { shortcutLabel } from "@/lib/shortcut";

describe("shortcutLabel", () => {
  it("uses ⌘ on macOS and Ctrl+ elsewhere", () => {
    expect(shortcutLabel("K", "MacIntel")).toBe("⌘K");
    expect(shortcutLabel("K", "Win32")).toBe("Ctrl+K");
    expect(shortcutLabel("K", "Linux x86_64")).toBe("Ctrl+K");
  });
});
