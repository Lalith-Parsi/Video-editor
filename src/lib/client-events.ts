/** Fire-and-forget analytics from the browser. Never throws, never blocks the UI. */
export function logReelPlay(reelId: string): void {
  try {
    void fetch("/api/events/reel-play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reelId }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // analytics must never break playback
  }
}
