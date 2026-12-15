//! A short two-note chime for "an agent needs you" (Web Audio, no asset needed).
let context: AudioContext | null = null;

export function playChime(): void {
  try {
    context ??= new AudioContext();
    const start = context.currentTime;
    [660, 880].forEach((frequency, i) => {
      const osc = context!.createOscillator();
      const gain = context!.createGain();
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, start + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.14 + 0.25);
      osc.connect(gain).connect(context!.destination);
      osc.start(start + i * 0.14);
      osc.stop(start + i * 0.14 + 0.3);
    });
  } catch {
    /* audio unavailable */
  }
}
