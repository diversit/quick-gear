export type PresetType = 'resistance' | 'power';

export type ConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'connected';

export interface BleDevice {
  id: string; // iOS peripheral UUID
  name: string; // advertised name; falls back to peripheral ID if absent
  rssi: number; // signal strength in dBm
}

export interface Preset {
  id: number; // 1–5
  name?: string; // user-customised label; absent = use translated default for this id
  type: PresetType;
  value: number; // 0–100 for resistance; 50–500 for power (watts)
}

export interface BikeData {
  rpm: number | null;
  watts: number | null;
}

export interface DeviceFeatures {
  supportsRpm: boolean;
  supportsWatts: boolean;
}

export interface BleLogEntry {
  id: number;
  time: string;
  direction: '→' | '←' | '·';
  message: string;
}
