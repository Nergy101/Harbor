import { describe, expect, it } from "vitest";
import { fileManagerName } from "@/lib/platform";

describe("fileManagerName", () => {
  it("names the platform's file manager", () => {
    expect(fileManagerName("MacIntel")).toBe("Finder");
    expect(fileManagerName("Win32")).toBe("Explorer");
    expect(fileManagerName("Linux x86_64")).toBe("Files");
  });
});
