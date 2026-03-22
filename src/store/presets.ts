import AsyncStorage from '@react-native-async-storage/async-storage';
import { Preset } from '../types';

const STORAGE_KEY = 'presets';

export const DEFAULT_PRESETS: Preset[] = [
  { id: 1, name: 'Heel makkelijk', type: 'resistance', value: 20 },
  { id: 2, name: 'Makkelijk', type: 'resistance', value: 30 },
  { id: 3, name: 'Normaal', type: 'resistance', value: 40 },
  { id: 4, name: 'Zwaar', type: 'resistance', value: 50 },
  { id: 5, name: 'Zwaarder', type: 'resistance', value: 60 },
];

export async function loadPresets(): Promise<Preset[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return DEFAULT_PRESETS;
  try {
    return JSON.parse(raw) as Preset[];
  } catch {
    return DEFAULT_PRESETS;
  }
}

export async function savePresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
