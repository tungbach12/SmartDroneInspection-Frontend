import { useEffect, useRef } from 'react';

export type GeofenceAlertSeverity = 'NONE' | 'PROXIMITY_50M' | 'NO_FLY_ZONE' | 'NO_FLY_BREACH';

function playToneSequence(
  ctx: AudioContext,
  frequencies: number[],
  durationMs: number,
  gapMs: number,
  gainValue: number,
) {
  let offset = ctx.currentTime;
  for (const freq of frequencies) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, offset);
    gain.gain.setValueAtTime(0.0001, offset);
    gain.gain.exponentialRampToValueAtTime(gainValue, offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, offset + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(offset);
    osc.stop(offset + durationMs / 1000 + 0.02);
    offset += (durationMs + gapMs) / 1000;
  }
}

/**
 * Generates offline Web Audio API caution (<= 50 m proximity) and urgent breach sirens whenever
 * drone telemetry enters or approaches a No-Fly Zone.
 */
export function useGeofenceAudioAlert({
  severity,
  muted = false,
}: {
  severity: GeofenceAlertSeverity;
  muted?: boolean;
}) {
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const isBreach = severity === 'NO_FLY_BREACH' || severity === 'NO_FLY_ZONE';
    const isProximity = severity === 'PROXIMITY_50M';
    if (muted || (!isBreach && !isProximity) || typeof window === 'undefined') {
      return undefined;
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) {
      return undefined;
    }

    let ctx = audioCtxRef.current;
    if (!ctx || ctx.state === 'closed') {
      try {
        ctx = new AudioCtxCtor();
        audioCtxRef.current = ctx;
      } catch {
        return undefined;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const triggerPattern = () => {
      if (!ctx || ctx.state === 'closed') return;
      try {
        if (isBreach) {
          playToneSequence(ctx, [880, 540, 880], 180, 50, 0.16);
        } else {
          playToneSequence(ctx, [660, 660], 110, 80, 0.12);
        }
      } catch {
        // Browser autoplay policy may block until user interaction
      }
    };

    triggerPattern();
    const intervalMs = isBreach ? 900 : 2000;
    const timer = window.setInterval(triggerPattern, intervalMs);
    return () => window.clearInterval(timer);
  }, [severity, muted]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
      audioCtxRef.current = null;
    };
  }, []);
}
