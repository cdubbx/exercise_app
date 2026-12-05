// Development-only timings contain stage names and durations, never account data.
export function startAuthTiming(flow: string) {
  const started = performance.now();
  let previous = started;
  return (stage: string) => {
    const now = performance.now();
    if (__DEV__ && (typeof process === 'undefined' || !process.env.JEST_WORKER_ID)) {
      console.info('[auth timing]', flow, stage, {
        elapsedMs: Math.round(now - started),
        stageMs: Math.round(now - previous),
      });
    }
    previous = now;
  };
}
