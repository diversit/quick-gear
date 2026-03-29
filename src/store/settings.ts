import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_DEBUGGING = 'debuggingEnabled';

export async function loadDebuggingEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(KEY_DEBUGGING);
  return raw === 'true';
}

export async function saveDebuggingEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY_DEBUGGING, String(enabled));
}
