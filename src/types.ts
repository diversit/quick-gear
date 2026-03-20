export type PresetType = 'resistance' | 'power';

export type ConnectionState = 'disconnected' | 'scanning' | 'connected';

export interface Preset {
  id: number; // 1–5
  name: string;
  type: PresetType;
  value: number; // 0–100 for resistance; 50–500 for power (watts)
}
