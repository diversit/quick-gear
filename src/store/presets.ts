import AsyncStorage from '@react-native-async-storage/async-storage';
import { Preset } from '../types';

const STORAGE_KEY = 'presets';

// Maps preset id → i18n key for the default label. Used wherever a preset name is displayed.
export const PRESET_TRANSLATION_KEYS: Record<number, string> = {
  1: 'presets.defaults.harder',
  2: 'presets.defaults.hard',
  3: 'presets.defaults.normal',
  4: 'presets.defaults.easy',
  5: 'presets.defaults.veryEasy',
};

export function getDefaultPresets(): Preset[] {
  return [
    { id: 1, type: 'resistance', value: 55 },
    { id: 2, type: 'resistance', value: 45 },
    { id: 3, type: 'resistance', value: 35 },
    { id: 4, type: 'resistance', value: 25 },
    { id: 5, type: 'resistance', value: 15 },
  ];
}

export async function loadPresets(): Promise<Preset[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return getDefaultPresets();
  try {
    return JSON.parse(raw) as Preset[];
  } catch {
    return getDefaultPresets();
  }
}

export async function savePresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
