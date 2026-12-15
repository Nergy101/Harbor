import { describe, expect, it } from "vitest";
import { cleanLines, stripAnsi, summarizeQuestion } from "@/lib/terminalText";

describe("terminal text", () => {
  it("strips colours, cursor moves and window titles", () => {
    expect(stripAnsi("\x1b[1;32mDone\x1b[0m \x1b[2K\x1b[1G ok \x1b]0;title\x07!")).toBe("Done  ok !");
  });

  it("drops box borders, blank and decoration-only lines and repeats", () => {
    const raw = "╭──────╮\r\n│ Do you want to proceed? │\r\n╰──────╯\r\n\r\nDo you want to proceed?\r\n";
    expect(cleanLines(raw)).toEqual(["Do you want to proceed?"]);
  });

  it("summarizes a permission prompt: context line, question and options", () => {
    const raw = [
      "Edit file src/app.ts",
      "lots of diff output",
      "more diff output",
      "Do you want to make this edit?",
      "❯ 1. Yes",
      "  2. No, and tell Claude what to do differently",
    ].join("\n");
    expect(summarizeQuestion(raw)).toEqual([
      "more diff output",
      "Do you want to make this edit?",
      "❯ 1. Yes",
      "2. No, and tell Claude what to do differently",
    ]);
  });

  it("falls back to the last lines when nothing is a question", () => {
    expect(summarizeQuestion("a1\nb2\nc3\nd4\ne5\nf6")).toEqual(["c3", "d4", "e5", "f6"]);
  });

  it("handles empty output", () => {
    expect(summarizeQuestion("")).toEqual([]);
  });
});
