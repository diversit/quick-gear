import { ConnectionState } from '../types';

export interface BleService {
  /** Scan for FTMS devices and connect to the first one found. */
  connect(): Promise<void>;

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
