import { BleService } from './BleService';
import { BleDevice, ConnectionState } from '../types';

export class MockBleService implements BleService {
  private listeners: Array<(state: ConnectionState) => void> = [];
  private state: ConnectionState = 'disconnected';
  private scanning = false;
  private connectFailure: boolean;

  constructor() {
    this.connectFailure = process.env.EXPO_PUBLIC_MOCK_CONNECT_FAIL === 'true';
  }

  simulateConnectionState(state: ConnectionState): void {
    this.state = state;
    this.listeners.forEach((cb) => cb(state));
  }

  simulateConnectFailure(shouldFail: boolean): void {
    this.connectFailure = shouldFail;
  }

  async scan(
    _serviceUuid: string,
    onDeviceFound: (device: BleDevice) => void,
    _onScanError?: (error: Error) => void,
  ): Promise<() => void> {
    if (this.scanning) {
      return () => {};
    }
    this.scanning = true;
    this.simulateConnectionState('scanning');

    const noDevices = process.env.EXPO_PUBLIC_MOCK_NO_DEVICES === 'true';
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (!noDevices) {
      timers.push(
        setTimeout(() => onDeviceFound({ id: 'mock-1', name: 'Mock Trainer 1', rssi: -55 }), 500),
      );
      timers.push(
        setTimeout(() => onDeviceFound({ id: 'mock-2', name: 'Mock Trainer 2', rssi: -75 }), 800),
      );
    }

    return () => {
      timers.forEach(clearTimeout);
      if (this.scanning) {
        this.scanning = false;
        this.simulateConnectionState('disconnected');
      }
    };
  }

  async connectToDevice(_id: string): Promise<void> {
    this.scanning = false;
    this.simulateConnectionState('connecting');
    await new Promise((r) => setTimeout(r, 500));
    if (this.connectFailure) {
      this.simulateConnectionState('disconnected');
      throw new Error('CONNECT_FAILED');
    }
    this.simulateConnectionState('connected');
  }

  async disconnect(): Promise<void> {
    this.simulateConnectionState('disconnected');
  }

  async readCharacteristic(_serviceUuid: string, _charUuid: string): Promise<Uint8Array> {
    return new Uint8Array(0);
  }

  async writeCharacteristic(
    _serviceUuid: string,
    _charUuid: string,
    _data: Uint8Array,
  ): Promise<void> {
    // No-op in mock
  }

  subscribeCharacteristic(
    _serviceUuid: string,
    _charUuid: string,
    _callback: (data: Uint8Array | null, error: Error | null) => void,
  ): () => void {
    return () => {};
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.state);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
