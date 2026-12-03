import { useEffect, useState } from 'react';

export function useCountdownMs(
  timerRunning: boolean,
  timerRemainingMs: number,
  syncedAtPerf: number,
): number {
  const [displayMs, setDisplayMs] = useState<number>(
    Math.max(0, timerRemainingMs),
  );

  useEffect(() => {
    const baseRemaining = Math.max(0, timerRemainingMs);
    if (!timerRunning) {
      setDisplayMs(baseRemaining);
      return;
    }

    const tick = () => {
      const elapsed = Math.max(0, performance.now() - syncedAtPerf);
      setDisplayMs(Math.max(0, baseRemaining - elapsed));
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [timerRunning, timerRemainingMs, syncedAtPerf]);

  return displayMs;
}
