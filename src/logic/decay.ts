import { DECAY_START_RATIO } from '../config/game';

/** 멀쩡 → 부패중 → 소멸 */
export type DecayState = 'intact' | 'decaying' | 'gone';

export function getDecayState(gameDays: number, decomposeDays: number): DecayState {
  if (gameDays >= decomposeDays) return 'gone';
  if (gameDays >= decomposeDays * DECAY_START_RATIO) return 'decaying';
  return 'intact';
}

export const DECAY_STATE_LABEL: Record<DecayState, string> = {
  intact: '멀쩡',
  decaying: '부패중',
  gone: '소멸',
};
