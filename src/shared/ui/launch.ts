import { create } from 'zustand';

/**
 * Transient "entering the control center" transition state. Triggered on
 * successful authentication, consumed by the app-level <ControlRoomLaunch>
 * overlay. Not persisted — it is a one-shot animation flag, never restored.
 */
interface LaunchState {
  launching: boolean;
  start: () => void;
  end: () => void;
}

export const useLaunch = create<LaunchState>((set) => ({
  launching: false,
  start: () => set({ launching: true }),
  end: () => set({ launching: false }),
}));

/** True when the OS asked for reduced motion — callers skip the sequence. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
