//! One tick of the attention watcher, per agent session: raise a notification, clear the flag, or do nothing.

export interface AttentionInput {
  // The user is looking at this terminal right now.
  watched: boolean;
  // Already flagged "needs attention".
  flagged: boolean;
  // Silent long enough that the agent is presumably waiting.
  quiet: boolean;
  // The screen itself says the agent waits for input (see inputPrompts.ts).
  asking: boolean;
  // This silence / this prompt was already notified or seen — never repeat it.
  alreadyHandled: boolean;
}

export type AttentionAction = "mark-seen" | "clear" | "raise" | "none";

export function decideAttention({ watched, flagged, quiet, asking, alreadyHandled }: AttentionInput): AttentionAction {
  if (watched) return "mark-seen";
  if (!quiet && !asking) return flagged ? "clear" : "none";
  return alreadyHandled ? "none" : "raise";
}
