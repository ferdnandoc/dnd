'use client';

import { DiceControl } from '@/components/dice/DiceControl';
import { useDice } from '@/components/dice/DiceProvider';
import { SafetyControl } from '@/components/safety/SafetyControl';
import { useSafety } from '@/components/safety/SafetyProvider';
import { SoundtrackControl } from '@/components/soundtrack/SoundtrackControl';
import { useSoundtrack } from '@/components/soundtrack/SoundtrackProvider';

/** The pause, the music and the dice, side by side in the corner of the campaign pages that have no place for them in a header. */
export function FloatingControls() {
  const pause = useSafety()?.floats;
  const music = useSoundtrack()?.floats;
  const dice = useDice()?.floats;
  if (!pause && !music && !dice) return null;
  return (
    // The panels open from this box. The room left on the right is for the Table log button.
    <div className="fixed bottom-3 left-3 z-30 flex max-w-[calc(100vw-7rem)] flex-wrap gap-2 print:hidden">
      {pause && <SafetyControl opens="up" />}
      {music && <SoundtrackControl opens="up" />}
      {dice && <DiceControl opens="up" />}
    </div>
  );
}
