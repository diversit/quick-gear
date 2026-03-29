import { BleDevice, ConnectionState } from '../types';

export interface BleService {
  /**
   * Scan for BLE peripherals advertising the given service UUID.
   * Emits 'scanning' immediately. Calls onDeviceFound per discovered device.
   * Returns a stop function that stops scanning and emits 'disconnected'.
   * Throws 'BLUETOOTH_OFF' if Bluetooth is not ready.
   */
  scan(
    serviceUuid: string,
    onDeviceFound: (device: BleDevice) => void,
    onScanError?: (error: Error) => void,
  ): Promise<() => void>;

  /**
   * Connect to a peripheral by ID.
   * Emits 'connecting' immediately, 'connected' on success.
   * Rejects on failure or 10s timeout.
   */
  connectToDevice(deviceId: string): Promise<void>;

  /** Disconnect from the current device. */
  disconnect(): Promise<void>;

  /** Read a characteristic value. Returns raw bytes. Throws if not connected. */
  readCharacteristic(serviceUuid: string, charUuid: string): Promise<Uint8Array>;

  /** Write bytes to a characteristic (with ATT response). Throws if not connected or write fails. */
  writeCharacteristic(serviceUuid: string, charUuid: string, data: Uint8Array): Promise<void>;

  /**
   * Subscribe to notifications/indications on a characteristic.
   * Returns an unsubscribe function.
   * Callback receives (data: Uint8Array | null, error: Error | null).
   */
  subscribeCharacteristic(
    serviceUuid: string,
    charUuid: string,
    callback: (data: Uint8Array | null, error: Error | null) => void,
  ): () => void;

  /** Subscribe to connection state changes. Returns unsubscribe function. */
  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void;
}
