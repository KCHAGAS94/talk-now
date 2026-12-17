import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';

/** Speeds the "Nativo" button cycles through when held. Starts slow: 0.5x when the app opens. */
export const NATIVE_SPEEDS = [0.5, 0.75, 1] as const;
export type NativeSpeed = (typeof NATIVE_SPEEDS)[number];

let current: NativeSpeed = 0.5;
const listeners = new Set<() => void>();

export function getNativeSpeed(): NativeSpeed {
  return current;
}

/** Moves to the next speed (0.5 → 0.75 → 1 → 0.5), shared by every "Nativo" button. */
export function cycleNativeSpeed(): NativeSpeed {
  const i = NATIVE_SPEEDS.indexOf(current);
  current = NATIVE_SPEEDS[(i + 1) % NATIVE_SPEEDS.length];
  Haptics.selectionAsync().catch(() => {});
  listeners.forEach((l) => l());
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNativeSpeed(): NativeSpeed {
  return useSyncExternalStore(subscribe, getNativeSpeed);
}

export function speedLabel(speed: NativeSpeed): string {
  return `${speed}x`;
}
