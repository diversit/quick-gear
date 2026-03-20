import { BleService } from './BleService';
import { ConnectionState } from '../types';

export class MockBleService implements BleService {
  private listeners: Array<(state: ConnectionState) => void> = [];
  private state: ConnectionState = 'disconnected';

  simulateConnectionState(state: ConnectionState): void {
    this.state = state;
    this.listeners.forEach((cb) => cb(state));
  }

  async connect(): Promise<void> {
    this.simulateConnectionState('scanning');
    await new Promise((r) => setTimeout(r, 500));
    this.simulateConnectionState('connected');
  }

  async disconnect(): Promise<void> {
    this.simulateConnectionState('disconnected');
  }

  async writeCommand(_command: Uint8Array): Promise<void> {
    // No-op in mock
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.state);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
