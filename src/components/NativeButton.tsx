import { cycleNativeSpeed, getNativeSpeed, speedLabel, useNativeSpeed } from '@/lib/nativeSpeed';

import { IconButton } from './ui';

/**
 * "Nativo" button: tap plays the native voice at the current speed,
 * press and hold cycles the speed (1x → 0.75x → 0.5x).
 */
export function NativeButton({
  onPlay,
  active,
}: {
  /** Called on tap with the speed (TTS rate) to play at. */
  onPlay: (rate: number) => void;
  active?: boolean;
}) {
  const speed = useNativeSpeed();
  return (
    <IconButton
      icon={active ? 'stop' : 'volume-high'}
      label="Nativo"
      badge={speedLabel(speed)}
      active={active}
      onPress={() => onPlay(getNativeSpeed())}
      onLongPress={cycleNativeSpeed}
    />
  );
}
