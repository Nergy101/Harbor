//! What the current operating system is called in the UI.

const currentPlatform = () => (typeof navigator === "undefined" ? "" : navigator.platform);

export function isMacPlatform(platform: string = currentPlatform()): boolean {
  return /mac|iphone|ipad/i.test(platform);
}

/** "Finder" on macOS, "Explorer" on Windows, "Files" elsewhere. */
export function fileManagerName(platform: string = currentPlatform()): string {
  if (isMacPlatform(platform)) return "Finder";
  return /win/i.test(platform) ? "Explorer" : "Files";
}
