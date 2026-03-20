import { BleManager, Device, State } from 'react-native-ble-plx';
import { Buffer } from 'buffer';
import { BleService } from './BleService';
import { BleDevice, ConnectionState } from '../types';

const FTMS_SERVICE_UUID = '00001826-0000-1000-8000-00805f9b34fb';
const CONTROL_POINT_UUID = '00002ad9-0000-1000-8000-00805f9b34fb';

const CONNECT_TIMEOUT_MS = 10_000;

export class RealBleService implements BleService {
  private manager = new BleManager();
  private device: Device | null = null;
  private listeners: Array<(state: ConnectionState) => void> = [];
  private connectionState: ConnectionState = 'disconnected';
  private scanning = false;

  private emit(state: ConnectionState) {
    this.connectionState = state;
    this.listeners.forEach((cb) => cb(state));
  }

  async scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void> {
    if (this.scanning) return () => {};

    const bleState = await this.manager.state();
    if (bleState !== State.PoweredOn) {
      throw new Error('BLUETOOTH_OFF');
    }

    this.scanning = true;
    this.emit('scanning');

    const seenIds = new Set<string>();

    this.manager.startDeviceScan([FTMS_SERVICE_UUID], null, (error, scannedDevice) => {
      // Mid-scan BLE error (e.g. adapter turned off) — stop and surface 'disconnected'
      if (error) {
        this.manager.stopDeviceScan();
        this.scanning = false;
        this.emit('disconnected');
        return;
      }
      if (!scannedDevice || seenIds.has(scannedDevice.id)) return;
      seenIds.add(scannedDevice.id);
      onDeviceFound({
        id: scannedDevice.id,
        name: scannedDevice.name ?? scannedDevice.id,
        rssi: scannedDevice.rssi ?? -100,
      });
    });

    return () => {
      if (this.scanning) {
        this.manager.stopDeviceScan();
        this.scanning = false;
        this.emit('disconnected');
      }
    };
  }

  async connectToDevice(deviceId: string): Promise<void> {
    // Stop any active scan without emitting 'disconnected'
    if (this.scanning) {
      this.manager.stopDeviceScan();
      this.scanning = false;
    }

    this.emit('connecting');

    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.emit('disconnected');
        reject(new Error('CONNECT_TIMEOUT'));
      }, CONNECT_TIMEOUT_MS);

      this.manager
        .connectToDevice(deviceId)
        .then(async (dev) => {
          clearTimeout(timeoutId);
          this.device = await dev.discoverAllServicesAndCharacteristics();
          this.device.onDisconnected(() => {
            this.device = null;
            this.emit('disconnected');
          });
          this.emit('connected');
          resolve();
        })
        .catch((err) => {
          clearTimeout(timeoutId);
          this.emit('disconnected');
          reject(err);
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
    if (!this.device) throw new Error('NOT_CONNECTED');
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
