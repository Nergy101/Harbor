//! Agents that announce on screen that they wait for you ("User input required…"). That is a far better signal
//! than silence: such screens often keep animating, so they never go quiet.

/** Per agent: texts that appear on screen only while it is waiting for an answer. */
const INPUT_PROMPT_MARKERS: Record<string, RegExp[]> = {
  vibe: [/user input required/i],
};

/** The screen shows the agent's own "waiting for input" marker. */
export function showsInputPrompt(cli: string, screenLines: string[]): boolean {
  const markers = INPUT_PROMPT_MARKERS[cli];
  if (!markers) return false;
  return screenLines.some((line) => markers.some((marker) => marker.test(line)));
}

/** Agents whose screen is worth scanning for a marker. */
export function hasInputPromptMarkers(cli: string): boolean {
  return cli in INPUT_PROMPT_MARKERS;
}
