import { BleManager, Device, State } from 'react-native-ble-plx';
import { Buffer } from 'buffer';
import { BleService } from './BleService';
import { BleDevice, ConnectionState } from '../types';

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

  async scan(
    serviceUuid: string,
    onDeviceFound: (device: BleDevice) => void,
    onScanError?: (error: Error) => void,
  ): Promise<() => void> {
    if (this.scanning) return () => {};

    const bleState = await this.manager.state();
    if (bleState !== State.PoweredOn) {
      throw new Error('BLUETOOTH_OFF');
    }

    this.scanning = true;
    this.emit('scanning');

    const seenIds = new Set<string>();

    this.manager.startDeviceScan([serviceUuid], null, (error, scannedDevice) => {
      if (error) {
        this.manager.stopDeviceScan();
        this.scanning = false;
        this.emit('disconnected');
        onScanError?.(error);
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

  async readCharacteristic(serviceUuid: string, charUuid: string): Promise<Uint8Array> {
    if (!this.device) throw new Error('NOT_CONNECTED');
    const char = await this.device.readCharacteristicForService(serviceUuid, charUuid);
    if (!char.value) return new Uint8Array(0);
    return new Uint8Array(Buffer.from(char.value, 'base64'));
  }

  async writeCharacteristic(
    serviceUuid: string,
    charUuid: string,
    data: Uint8Array,
  ): Promise<void> {
    if (!this.device) throw new Error('NOT_CONNECTED');
    const base64 = Buffer.from(data).toString('base64');
    await this.device.writeCharacteristicWithResponseForService(serviceUuid, charUuid, base64);
  }

  subscribeCharacteristic(
    serviceUuid: string,
    charUuid: string,
    callback: (data: Uint8Array | null, error: Error | null) => void,
  ): () => void {
    if (!this.device) throw new Error('NOT_CONNECTED');
    const subscription = this.device.monitorCharacteristicForService(
      serviceUuid,
      charUuid,
      (err, char) => {
        if (err) {
          callback(null, err);
          return;
        }
        if (!char?.value) {
          callback(null, null);
          return;
        }
        callback(new Uint8Array(Buffer.from(char.value, 'base64')), null);
      },
    );
    return () => subscription.remove();
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.connectionState);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
