import AsyncStorage from '@react-native-async-storage/async-storage';

export interface StoredDevice {
  id: string;
  name: string;
}

const STORAGE_KEY = 'lastDevice';

export async function loadLastDevice(): Promise<StoredDevice | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.id === 'string' && typeof parsed?.name === 'string') {
      return parsed as StoredDevice;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveLastDevice(device: StoredDevice): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(device));
}
