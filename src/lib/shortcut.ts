//! Keyboard-shortcut labels for the current platform: "⌘K" on macOS, "Ctrl+K" elsewhere.
import { isMacPlatform } from "@/lib/platform";

export function shortcutLabel(key: string, platform?: string): string {
  return isMacPlatform(platform) ? `⌘${key}` : `Ctrl+${key}`;
}
