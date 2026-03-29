import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadLastDevice, saveLastDevice } from '../../src/store/device';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('loadLastDevice', () => {
  it('returns null when nothing is stored', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    expect(await loadLastDevice()).toBeNull();
  });

  it('returns the stored device when valid', async () => {
    const device = { id: 'abc-123', name: 'My Trainer' };
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(device));
    expect(await loadLastDevice()).toEqual(device);
  });

  it('returns null when stored data is malformed JSON', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('not-json{{{');
    expect(await loadLastDevice()).toBeNull();
  });

  it('returns null when stored data is missing the name field', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify({ id: 'abc' }));
    expect(await loadLastDevice()).toBeNull();
  });

  it('returns null when stored data is missing the id field', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify({ name: 'Trainer' }));
    expect(await loadLastDevice()).toBeNull();
  });
});

describe('saveLastDevice', () => {
  it('persists the device as JSON under the lastDevice key', async () => {
    const device = { id: 'abc-123', name: 'My Trainer' };
    await saveLastDevice(device);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('lastDevice', JSON.stringify(device));
  });
});
