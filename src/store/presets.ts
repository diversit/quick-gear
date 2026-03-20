import AsyncStorage from '@react-native-async-storage/async-storage';
import { Preset } from '../types';
import { DEFAULT_PRESETS } from './defaults';

const STORAGE_KEY = 'presets';

export async function loadPresets(): Promise<Preset[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return DEFAULT_PRESETS;
  return JSON.parse(raw) as Preset[];
}

export async function savePresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
