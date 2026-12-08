import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';

/** Speeds the "Nativo" button cycles through when held. */
export const NATIVE_SPEEDS = [1, 0.75, 0.5] as const;
export type NativeSpeed = (typeof NATIVE_SPEEDS)[number];

let current: NativeSpeed = 1;
const listeners = new Set<() => void>();

export function getNativeSpeed(): NativeSpeed {
  return current;
}

/** Moves to the next speed (1 → 0.75 → 0.5 → 1), shared by every "Nativo" button. */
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
