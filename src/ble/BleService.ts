import { BleDevice, ConnectionState } from '../types';

export interface BleService {
  /**
   * Start scanning for FTMS devices.
   * - Performs the Bluetooth power/permission check; throws 'BLUETOOTH_OFF' if BT is not ready.
   * - Emits 'scanning' immediately before scanning begins.
   * - Calls onDeviceFound for each newly discovered device.
   * - If called while already scanning, is a no-op (returns a no-op stop function).
   * - The Promise resolves immediately after the scan has started (before any onDeviceFound calls).
   * - The returned stop function stops the scan and emits 'disconnected'.
   */
  scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void>;

  /**
   * Connect to a specific device by its peripheral ID.
   * - Stops any active scan internally without emitting 'disconnected'.
   * - Emits 'connecting' immediately on call.
   * - Emits 'connected' on success, 'disconnected' on failure.
   * - Rejects on connection failure or 10 s timeout.
   */
  connectToDevice(deviceId: string): Promise<void>;

  /** Disconnect from the current device. */
  disconnect(): Promise<void>;

  /** Write a raw FTMS Control Point command. */
  writeCommand(command: Uint8Array): Promise<void>;

  /**
   * Subscribe to connection state changes.
   * Returns an unsubscribe function.
   */
  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void;
}
