import { BikeData, BleDevice, BleLogEntry, ConnectionState, DeviceFeatures } from '../types';

export interface IFtmsService {
  scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void>;
  connectToDevice(deviceId: string): Promise<void>;
  disconnect(): Promise<void>;
  setResistance(percent: number): Promise<void>;
  setPower(watts: number): Promise<void>;
  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void;
  onBikeData(callback: (data: BikeData) => void): () => void;
  onLogEntry(callback: (entry: BleLogEntry) => void): () => void;
  onDeviceFeatures(callback: (features: DeviceFeatures) => void): () => void;
}
