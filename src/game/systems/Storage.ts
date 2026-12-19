import { STORAGE_KEY } from '../constants.ts';
import type { SaveData } from '../types.ts';

const DEFAULT_SAVE: SaveData = {
  bestTime: 0,
  bestScore: 0,
  bestLevel: 1,
  totalKills: 0,
  muted: false,
  haptics: true
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      bestTime: typeof parsed.bestTime === 'number' && Number.isFinite(parsed.bestTime) ? parsed.bestTime : 0,
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      bestLevel: typeof parsed.bestLevel === 'number' && Number.isFinite(parsed.bestLevel) ? parsed.bestLevel : 1,
      totalKills: typeof parsed.totalKills === 'number' && Number.isFinite(parsed.totalKills) ? parsed.totalKills : 0,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      haptics: typeof parsed.haptics === 'boolean' ? parsed.haptics : true
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
