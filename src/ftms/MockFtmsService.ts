import { BikeData, BleDevice, BleLogEntry, ConnectionState, DeviceFeatures } from '../types';
import { IFtmsService } from './IFtmsService';

export class MockFtmsService implements IFtmsService {
  private listeners: Array<(state: ConnectionState) => void> = [];
  private bikeDataListeners: Array<(data: BikeData) => void> = [];
  private logListeners: Array<(entry: BleLogEntry) => void> = [];
  private deviceFeaturesListeners: Array<(features: DeviceFeatures) => void> = [];
  private state: ConnectionState = 'disconnected';
  private scanning = false;
  private connectFailure: boolean;
  private bikeDataInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.connectFailure = process.env.EXPO_PUBLIC_MOCK_CONNECT_FAIL === 'true';
  }

  // --- Helper methods for test use ---

  simulateConnectionState(state: ConnectionState): void {
    this.state = state;
    this.listeners.forEach((cb) => cb(state));
  }

  simulateConnectFailure(shouldFail: boolean): void {
    this.connectFailure = shouldFail;
  }

  // --- IFtmsService ---

  async scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void> {
    if (this.scanning) {
      return () => {};
    }

    this.scanning = true;
    this.simulateConnectionState('scanning');

    const timers: ReturnType<typeof setTimeout>[] = [];

    if (process.env.EXPO_PUBLIC_MOCK_NO_DEVICES !== 'true') {
      timers.push(
        setTimeout(() => {
          onDeviceFound({ id: 'mock-1', name: 'Mock Trainer 1', rssi: -55 });
        }, 500),
      );
      timers.push(
        setTimeout(() => {
          onDeviceFound({ id: 'mock-2', name: 'Mock Trainer 2', rssi: -75 });
        }, 800),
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

    await new Promise<void>((resolve) => setTimeout(resolve, 500));

    if (this.connectFailure) {
      this.simulateConnectionState('disconnected');
      throw new Error('CONNECT_FAILED');
    }

    this.simulateConnectionState('connected');
    this.deviceFeaturesListeners.forEach((cb) => cb({ supportsRpm: true, supportsWatts: true }));

    // Start broadcasting mock bike data (85 RPM, 180W)
    this.bikeDataInterval = setInterval(() => {
      this.bikeDataListeners.forEach((cb) => cb({ rpm: 85, watts: 180 }));
    }, 1000);
  }

  async disconnect(): Promise<void> {
    if (this.bikeDataInterval) {
      clearInterval(this.bikeDataInterval);
      this.bikeDataInterval = null;
    }
    this.simulateConnectionState('disconnected');
  }

  async setResistance(_percent: number): Promise<void> {
    // No-op: mock doesn't control a real trainer
  }

  async setPower(_watts: number): Promise<void> {
    // No-op: mock doesn't control a real trainer
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.state);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  onBikeData(callback: (data: BikeData) => void): () => void {
    this.bikeDataListeners.push(callback);
    return () => {
      this.bikeDataListeners = this.bikeDataListeners.filter((cb) => cb !== callback);
    };
  }

  onLogEntry(callback: (entry: BleLogEntry) => void): () => void {
    this.logListeners.push(callback);
    return () => {
      this.logListeners = this.logListeners.filter((cb) => cb !== callback);
    };
  }

  onDeviceFeatures(callback: (features: DeviceFeatures) => void): () => void {
    this.deviceFeaturesListeners.push(callback);
    return () => {
      this.deviceFeaturesListeners = this.deviceFeaturesListeners.filter((cb) => cb !== callback);
    };
  }
}
