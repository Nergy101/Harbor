import { describe, expect, it } from "vitest";
import { commonPrefix, pathTokenAt, replaceRange } from "@/lib/pathCompletion";

describe("pathTokenAt", () => {
  it("finds an absolute, home or relative path ending at the caret", () => {
    expect(pathTokenAt("open /Users/me/co", 17)).toEqual({ start: 5, text: "/Users/me/co" });
    expect(pathTokenAt("~/co", 4)).toEqual({ start: 0, text: "~/co" });
    expect(pathTokenAt("see ./src/vi", 12)).toEqual({ start: 4, text: "./src/vi" });
    expect(pathTokenAt("src/vi", 6)).toEqual({ start: 0, text: "src/vi" });
  });

  it("ignores ordinary words and empty positions", () => {
    expect(pathTokenAt("hello wor", 9)).toBeNull();
    expect(pathTokenAt("hello ", 6)).toBeNull();
    expect(pathTokenAt("", 0)).toBeNull();
  });

  it("only looks left of the caret", () => {
    expect(pathTokenAt("~/code/harbor", 6)).toEqual({ start: 0, text: "~/code" });
  });
});

describe("commonPrefix", () => {
  it("returns the shared start", () => {
    expect(commonPrefix(["~/code/", "~/codeberg/", "~/coder"])).toBe("~/code");
    expect(commonPrefix(["a/", "b/"])).toBe("");
    expect(commonPrefix(["only"])).toBe("only");
    expect(commonPrefix([])).toBe("");
  });
});

describe("replaceRange", () => {
  it("swaps the typed path for the completion", () => {
    expect(replaceRange("cd ~/co now", 3, 7, "~/code/")).toBe("cd ~/code/ now");
  });
});
