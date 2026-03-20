import { BleManager, Device, State } from 'react-native-ble-plx';
import { Buffer } from 'buffer';
import { BleService } from './BleService';
import { ConnectionState } from '../types';

// Full 128-bit UUIDs required by react-native-ble-plx
const FTMS_SERVICE_UUID = '00001826-0000-1000-8000-00805f9b34fb';
const CONTROL_POINT_UUID = '00002ad9-0000-1000-8000-00805f9b34fb';

export class RealBleService implements BleService {
  private manager = new BleManager();
  private device: Device | null = null;
  private listeners: Array<(state: ConnectionState) => void> = [];
  private connectionState: ConnectionState = 'disconnected';

  private emit(state: ConnectionState) {
    this.connectionState = state;
    this.listeners.forEach((cb) => cb(state));
  }

  async connect(): Promise<void> {
    const bleState = await this.manager.state();
    if (bleState !== State.PoweredOn) {
      throw new Error('Bluetooth is niet ingeschakeld.');
    }

    this.emit('scanning');

    const SCAN_TIMEOUT_MS = 15_000;

    return new Promise((resolve, reject) => {
      let settled = false;

      const finish = (err?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        this.manager.stopDeviceScan();
        if (err) {
          this.emit('disconnected');
          reject(err);
        }
      };

      const timeoutId = setTimeout(() => {
        finish(new Error('Geen Zwift Hub gevonden binnen 15 seconden.'));
      }, SCAN_TIMEOUT_MS);

      this.manager.startDeviceScan([FTMS_SERVICE_UUID], null, async (error, scannedDevice) => {
        if (settled) return;
        if (error) {
          finish(error);
          return;
        }
        if (!scannedDevice) return;

        finish(); // stop scan, clear timeout, mark settled
        try {
          this.device = await scannedDevice.connect();
          await this.device.discoverAllServicesAndCharacteristics();

          this.device.onDisconnected(() => {
            this.device = null;
            this.emit('disconnected');
          });

          this.emit('connected');
          resolve();
        } catch (err) {
          this.emit('disconnected');
          reject(err);
        }
      });
    });
  }

  async disconnect(): Promise<void> {
    if (this.device) {
      await this.device.cancelConnection();
      this.device = null;
    }
    this.emit('disconnected');
  }

  async writeCommand(command: Uint8Array): Promise<void> {
    if (!this.device) throw new Error('Not connected');
    const base64 = Buffer.from(command).toString('base64');
    await this.device.writeCharacteristicWithResponseForService(
      FTMS_SERVICE_UUID,
      CONTROL_POINT_UUID,
      base64,
    );
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.connectionState);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
