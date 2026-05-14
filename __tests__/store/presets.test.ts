import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadPresets, savePresets, getDefaultPresets } from '../../src/store/presets';
import { Preset } from '../../src/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
}));
beforeEach(() => {
  jest.clearAllMocks();
});

describe('loadPresets', () => {
  it('returns default presets when storage is empty', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    const presets = await loadPresets();
    expect(presets).toEqual(getDefaultPresets());
  });

  it('returns stored presets when they exist', async () => {
    const stored: Preset[] = [
      { id: 1, name: 'Custom', type: 'power', value: 200 },
      ...getDefaultPresets().slice(1),
    ];
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(stored));
    const presets = await loadPresets();
    expect(presets[0].name).toBe('Custom');
    expect(presets[0].type).toBe('power');
  });
});

describe('savePresets', () => {
  it('persists presets as JSON', async () => {
    await savePresets(getDefaultPresets());
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      'presets',
      JSON.stringify(getDefaultPresets()),
    );
  });
});
