# Device Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the auto-connect flow with a user-driven bottom-sheet device picker that scans for FTMS devices, lets the user choose one, connects to it, and remembers the choice for next time.

**Architecture:** `BleService` interface is split from one `connect()` into `scan()` (returns a stop function) and `connectToDevice(id)`. A new `DevicePicker` component manages its own scan lifecycle and renders as a bottom sheet `Modal`. `app/index.tsx` controls when the picker is shown and handles the connection result. A new `src/store/device.ts` module persists the last chosen device.

**Tech Stack:** React Native Modal, react-native-ble-plx, AsyncStorage, i18next, NativeWind v4, Expo managed workflow (iOS only)

**Spec:** `docs/superpowers/specs/2026-03-20-device-picker-design.md`

---

## File Map

**New files:**

- `src/store/device.ts` — `loadLastDevice()` / `saveLastDevice()` using AsyncStorage
- `__tests__/store/device.test.ts` — unit tests for device storage
- `components/DevicePicker.tsx` — bottom sheet component with scan lifecycle
- `.maestro/_connect.yaml` — reusable Maestro sub-flow for connecting via picker
- `.maestro/sheet-dismissed.yaml` — new E2E flow: sheet dismissed without selecting
- `.maestro/scan-timeout.yaml` — new E2E flow: no devices found after 15 s
- `.maestro/auto-reconnect-success.yaml` — new E2E flow: remembered device connects on launch
- `.maestro/auto-reconnect-failure.yaml` — new E2E flow: remembered device fails, picker opens

**Modified files:**

- `src/types.ts` — add `BleDevice`; add `'connecting'` to `ConnectionState`
- `src/ble/BleService.ts` — replace `connect()` with `scan()` + `connectToDevice()`
- `src/ble/MockBleService.ts` — implement new interface; add `simulateConnectFailure()`
- `src/ble/RealBleService.ts` — implement `scan()` + `connectToDevice()`; remove `connect()`
- `src/i18n/nl.ts` — add device picker keys; add `home.status.connecting`; remove `home.deviceName`
- `app/index.tsx` — integrate `DevicePicker`; auto-connect on mount; updated status/layout logic
- `.maestro/connect.yaml` — update to go through picker
- `.maestro/disconnect.yaml` — update to go through picker
- `.maestro/select-preset.yaml` — update to go through picker

**Not modified:**

- `.maestro/open-settings.yaml` — safe: `launchApp` clears AsyncStorage, auto-connect never fires
- `.maestro/edit-preset.yaml` — same reason

---

## Task 1: Update types

**Files:**

- Modify: `src/types.ts`

- [ ] **Step 1: Add `BleDevice` and extend `ConnectionState`**

  Replace the existing `ConnectionState` line and add the new type. The file should read:

  ```ts
  export type PresetType = 'resistance' | 'power';

  export type ConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'connected';

  export interface BleDevice {
    id: string; // iOS peripheral UUID
    name: string; // advertised name; falls back to peripheral ID if absent
    rssi: number; // signal strength in dBm
  }

  export interface Preset {
    id: number;
    name: string;
    type: PresetType;
    value: number;
  }
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: errors about missing `scan`/`connectToDevice` on `BleService` implementations — these are expected and will be fixed in later tasks. `ConnectionState` and `BleDevice` errors should be zero.

- [ ] **Step 3: Commit**

  ```bash
  git add src/types.ts
  git commit -m "feat: add BleDevice type and 'connecting' ConnectionState"
  ```

---

## Task 2: Update BleService interface

**Files:**

- Modify: `src/ble/BleService.ts`

- [ ] **Step 1: Replace `connect()` with `scan()` and `connectToDevice()`**

  ```ts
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
  ```

- [ ] **Step 2: Commit**

  ```bash
  git add src/ble/BleService.ts
  git commit -m "feat: replace connect() with scan() + connectToDevice() in BleService interface"
  ```

---

## Task 3: Update MockBleService

**Files:**

- Modify: `src/ble/MockBleService.ts`

- [ ] **Step 1: Rewrite MockBleService**

  ```ts
  import { BleService } from './BleService';
  import { BleDevice, ConnectionState } from '../types';

  export class MockBleService implements BleService {
    private listeners: Array<(state: ConnectionState) => void> = [];
    private state: ConnectionState = 'disconnected';
    private scanning = false;
    private connectFailure: boolean;

    constructor() {
      this.connectFailure = process.env.EXPO_PUBLIC_MOCK_CONNECT_FAIL === 'true';
    }

    simulateConnectionState(state: ConnectionState): void {
      this.state = state;
      this.listeners.forEach((cb) => cb(state));
    }

    simulateConnectFailure(shouldFail: boolean): void {
      this.connectFailure = shouldFail;
    }

    async scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void> {
      if (this.scanning) {
        // Return a safe no-op that still honours the contract if called
        return () => {};
      }
      this.scanning = true;
      this.simulateConnectionState('scanning');

      const noDevices = process.env.EXPO_PUBLIC_MOCK_NO_DEVICES === 'true';
      const timers: ReturnType<typeof setTimeout>[] = [];

      if (!noDevices) {
        timers.push(
          setTimeout(() => onDeviceFound({ id: 'mock-1', name: 'Mock Trainer 1', rssi: -55 }), 500),
        );
        timers.push(
          setTimeout(() => onDeviceFound({ id: 'mock-2', name: 'Mock Trainer 2', rssi: -75 }), 800),
        );
      }

      // Stop function checks this.scanning at call time — safe even if connectToDevice
      // already cleared it internally.
      return () => {
        timers.forEach(clearTimeout);
        if (this.scanning) {
          this.scanning = false;
          this.simulateConnectionState('disconnected');
        }
      };
    }

    async connectToDevice(_id: string): Promise<void> {
      this.scanning = false; // stop any internal scan tracking
      this.simulateConnectionState('connecting');
      await new Promise((r) => setTimeout(r, 500));
      if (this.connectFailure) {
        this.simulateConnectionState('disconnected');
        throw new Error('CONNECT_FAILED');
      }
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
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: `MockBleService` errors gone. `RealBleService` still has errors — expected.

- [ ] **Step 3: Commit**

  ```bash
  git add src/ble/MockBleService.ts
  git commit -m "feat: implement scan() + connectToDevice() in MockBleService"
  ```

---

## Task 4: Device storage — tests then implementation

**Files:**

- Create: `__tests__/store/device.test.ts`
- Create: `src/store/device.ts`

- [ ] **Step 1: Write the failing tests**

  Create `__tests__/store/device.test.ts`:

  ```ts
  import AsyncStorage from '@react-native-async-storage/async-storage';
  import { loadLastDevice, saveLastDevice } from '../../src/store/device';

  jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
  }));

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('loadLastDevice', () => {
    it('returns null when nothing is stored', async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
      expect(await loadLastDevice()).toBeNull();
    });

    it('returns the stored device when valid', async () => {
      const device = { id: 'abc-123', name: 'My Trainer' };
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(device));
      expect(await loadLastDevice()).toEqual(device);
    });

    it('returns null when stored data is malformed JSON', async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue('not-json{{{');
      expect(await loadLastDevice()).toBeNull();
    });

    it('returns null when stored data is missing the name field', async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify({ id: 'abc' }));
      expect(await loadLastDevice()).toBeNull();
    });

    it('returns null when stored data is missing the id field', async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify({ name: 'Trainer' }));
      expect(await loadLastDevice()).toBeNull();
    });
  });

  describe('saveLastDevice', () => {
    it('persists the device as JSON under the lastDevice key', async () => {
      const device = { id: 'abc-123', name: 'My Trainer' };
      await saveLastDevice(device);
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('lastDevice', JSON.stringify(device));
    });
  });
  ```

- [ ] **Step 2: Run tests to verify they fail**

  ```bash
  npm test -- __tests__/store/device.test.ts
  ```

  Expected: FAIL — "Cannot find module '../../src/store/device'"

- [ ] **Step 3: Write the implementation**

  Create `src/store/device.ts`:

  ```ts
  import AsyncStorage from '@react-native-async-storage/async-storage';

  export interface StoredDevice {
    id: string;
    name: string;
  }

  const STORAGE_KEY = 'lastDevice';

  export async function loadLastDevice(): Promise<StoredDevice | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.id === 'string' && typeof parsed?.name === 'string') {
        return parsed as StoredDevice;
      }
      return null;
    } catch {
      return null;
    }
  }

  export async function saveLastDevice(device: StoredDevice): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(device));
  }
  ```

- [ ] **Step 4: Run tests to verify they pass**

  ```bash
  npm test -- __tests__/store/device.test.ts
  ```

  Expected: PASS — 6 tests

- [ ] **Step 5: Commit**

  ```bash
  git add src/store/device.ts __tests__/store/device.test.ts
  git commit -m "feat: add device storage module with loadLastDevice/saveLastDevice"
  ```

---

## Task 5: i18n keys

**Files:**

- Modify: `src/i18n/nl.ts`

- [ ] **Step 1: Update translations**

  Replace the entire `nl.ts` file content:

  ```ts
  const nl = {
    home: {
      status: {
        connected: 'VERBONDEN',
        connecting: 'VERBINDEN...',
        disconnected: 'NIET VERBONDEN',
        scanning: 'ZOEKEN...',
      },
      connectButton: 'Verbinden',
      connectError: {
        title: 'Verbinding mislukt',
        message:
          'Kan geen verbinding maken. Controleer of Bluetooth aanstaat en de trainer aan is.',
      },
      devicePicker: {
        title: 'Kies een trainer',
        scanning: 'Zoeken naar apparaten…',
        noDevices: 'Geen apparaten gevonden',
        retry: 'Opnieuw scannen',
        connectError: 'Verbinding mislukt. Kies opnieuw.',
        reconnectError: 'Kon niet verbinden met {{name}}, zoek opnieuw.',
      },
    },
    settings: {
      title: 'Instellingen',
      back: 'Terug',
      resistanceUnit: '%',
      wattsUnit: 'W',
      presetTypes: {
        resistance: 'Weerstand %',
        power: 'Watts',
      },
    },
    presetDetail: {
      namePlaceholder: 'Naam',
      resistanceLabel: 'Weerstand',
      powerLabel: 'Vermogen',
    },
  } as const;

  export default nl;
  ```

  Note: `home.deviceName` is removed. `home.status.connecting` is added.

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: errors in `app/index.tsx` about `t('home.deviceName')` — expected, will be fixed in Task 8.

- [ ] **Step 3: Commit**

  ```bash
  git add src/i18n/nl.ts
  git commit -m "feat: add device picker i18n keys and connecting status"
  ```

---

## Task 6: Update RealBleService

**Files:**

- Modify: `src/ble/RealBleService.ts`

- [ ] **Step 1: Rewrite RealBleService**

  ```ts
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
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: `RealBleService` errors gone. Only `app/index.tsx` errors about `t('home.deviceName')` remain.

- [ ] **Step 3: Run all tests**

  ```bash
  npm test
  ```

  Expected: all tests pass.

- [ ] **Step 4: Commit**

  ```bash
  git add src/ble/RealBleService.ts
  git commit -m "feat: implement scan() + connectToDevice() in RealBleService"
  ```

---

## Task 7: DevicePicker component

**Files:**

- Create: `components/DevicePicker.tsx`

- [ ] **Step 1: Create the component**

  ```tsx
  import React, { useCallback, useEffect, useRef, useState } from 'react';
  import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
  import { useTranslation } from 'react-i18next';
  import { useBle } from '../src/ble/BleContext';
  import { BleDevice } from '../src/types';

  function rssiToBars(rssi: number): number {
    if (rssi > -60) return 3;
    if (rssi >= -80) return 2;
    return 1;
  }

  function RssiBars({ rssi }: { rssi: number }) {
    const bars = rssiToBars(rssi);
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
        {[1, 2, 3].map((n) => (
          <View
            key={n}
            style={{
              height: n * 4 + 4,
              width: 5,
              borderRadius: 2,
              backgroundColor: n <= bars ? '#60a5fa' : '#334155',
            }}
          />
        ))}
      </View>
    );
  }

  interface DevicePickerProps {
    visible: boolean;
    reconnectErrorName?: string | null;
    connectError?: boolean;
    onSelectDevice: (device: BleDevice) => void;
    onDismiss: () => void;
    /** Called when scan() throws (e.g. Bluetooth off). Parent handles the Alert. */
    onScanError: () => void;
  }

  export function DevicePicker({
    visible,
    reconnectErrorName,
    connectError,
    onSelectDevice,
    onDismiss,
    onScanError,
  }: DevicePickerProps) {
    const { t } = useTranslation();
    const ble = useBle();
    const [devices, setDevices] = useState<BleDevice[]>([]);
    const [timedOut, setTimedOut] = useState(false);
    const stopScanRef = useRef<(() => void) | null>(null);
    const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const startScan = useCallback(async () => {
      setDevices([]);
      setTimedOut(false);

      // Set timeout before awaiting scan() so it is always running during the
      // empty-list phase. Cleared on first device found (no-devices case
      // irrelevant once devices appear).
      scanTimeoutRef.current = setTimeout(() => setTimedOut(true), 15_000);

      try {
        const stop = await ble.scan((device) => {
          if (scanTimeoutRef.current) {
            clearTimeout(scanTimeoutRef.current);
            scanTimeoutRef.current = null;
          }
          setDevices((prev) => {
            if (prev.find((d) => d.id === device.id)) return prev;
            return [...prev, device];
          });
        });
        stopScanRef.current = stop;
      } catch {
        // scan() threw — most likely BLUETOOTH_OFF. Close picker and let parent show Alert.
        if (scanTimeoutRef.current) {
          clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = null;
        }
        onScanError();
      }
    }, [ble, onScanError]);

    useEffect(() => {
      if (!visible) return;
      startScan();
      return () => {
        if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
        stopScanRef.current?.();
        stopScanRef.current = null;
      };
    }, [visible, startScan]);

    const handleDismiss = useCallback(() => {
      stopScanRef.current?.();
      stopScanRef.current = null;
      onDismiss();
    }, [onDismiss]);

    const handleSelect = useCallback(
      (device: BleDevice) => {
        // Do NOT call stopScanRef — connectToDevice() stops the scan internally
        stopScanRef.current = null;
        onSelectDevice(device);
      },
      [onSelectDevice],
    );

    return (
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={handleDismiss}
        statusBarTranslucent
      >
        {/* Backdrop */}
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }}
          activeOpacity={1}
          onPress={handleDismiss}
          testID="device-picker-backdrop"
        />

        {/* Sheet */}
        <View
          style={{
            backgroundColor: '#1a1a2e',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 32,
          }}
          testID="device-picker-sheet"
        >
          <Text
            style={{
              color: '#e2e8f0',
              fontSize: 18,
              fontWeight: 'bold',
              textAlign: 'center',
              marginBottom: 16,
            }}
          >
            {t('home.devicePicker.title')}
          </Text>

          {reconnectErrorName ? (
            <Text
              style={{ color: '#fbbf24', fontSize: 14, textAlign: 'center', marginBottom: 12 }}
              testID="reconnect-error-banner"
            >
              {t('home.devicePicker.reconnectError', { name: reconnectErrorName })}
            </Text>
          ) : null}

          {connectError ? (
            <Text
              style={{ color: '#fbbf24', fontSize: 14, textAlign: 'center', marginBottom: 12 }}
              testID="connect-error-banner"
            >
              {t('home.devicePicker.connectError')}
            </Text>
          ) : null}

          {devices.length === 0 && !timedOut ? (
            <ActivityIndicator
              size="large"
              color="#60a5fa"
              style={{ marginVertical: 24 }}
              testID="scanner-loading"
            />
          ) : null}

          {timedOut && devices.length === 0 ? (
            <View style={{ alignItems: 'center', marginVertical: 24, gap: 12 }}>
              <Text style={{ color: '#94a3b8' }}>{t('home.devicePicker.noDevices')}</Text>
              <TouchableOpacity
                style={{
                  backgroundColor: '#1d4ed8',
                  paddingVertical: 12,
                  paddingHorizontal: 32,
                  borderRadius: 12,
                }}
                onPress={startScan}
                testID="retry-scan-button"
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                  {t('home.devicePicker.retry')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {devices.map((device) => (
            <TouchableOpacity
              key={device.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#1e2a3a',
                borderRadius: 12,
                paddingHorizontal: 16,
                paddingVertical: 16,
                marginBottom: 8,
              }}
              onPress={() => handleSelect(device)}
              testID={`device-row-${device.id}`}
            >
              <Text style={{ color: '#e2e8f0', fontWeight: 'bold', fontSize: 16 }}>
                {device.name}
              </Text>
              <RssiBars rssi={device.rssi} />
            </TouchableOpacity>
          ))}
        </View>
      </Modal>
    );
  }
  ```

  Note: inline styles are used instead of NativeWind className because the `Modal` renders outside the NativeWind provider tree on some Expo versions; this avoids potential styling issues.

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: no new errors.

- [ ] **Step 3: Commit**

  ```bash
  git add components/DevicePicker.tsx
  git commit -m "feat: add DevicePicker bottom sheet component"
  ```

---

## Task 8: Update Home screen

**Files:**

- Modify: `app/index.tsx`

- [ ] **Step 1: Rewrite `app/index.tsx`**

  ```tsx
  import React, { useCallback, useEffect, useState } from 'react';
  import { Alert, StatusBar, Text, TouchableOpacity, View } from 'react-native';
  import { SafeAreaView } from 'react-native-safe-area-context';
  import { router, useFocusEffect } from 'expo-router';
  import { useTranslation } from 'react-i18next';
  import { useBle } from '../src/ble/BleContext';
  import { buildPowerCommand, buildResistanceCommand } from '../src/ble/ftms';
  import { loadPresets } from '../src/store/presets';
  import { loadLastDevice, saveLastDevice } from '../src/store/device';
  import { DevicePicker } from '../components/DevicePicker';
  import { BleDevice, ConnectionState, Preset } from '../src/types';

  export default function HomeScreen() {
    const { t } = useTranslation();
    const ble = useBle();
    const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
    const [presets, setPresets] = useState<Preset[]>([]);
    const [activePresetId, setActivePresetId] = useState<number | null>(null);
    const [showPicker, setShowPicker] = useState(false);
    const [connectError, setConnectError] = useState(false);
    const [reconnectErrorName, setReconnectErrorName] = useState<string | null>(null);
    const [connectedDeviceName, setConnectedDeviceName] = useState<string | null>(null);

    useEffect(() => {
      const unsubscribe = ble.onConnectionStateChange(setConnectionState);
      return unsubscribe;
    }, [ble]);

    // Auto-connect to last known device on mount
    useEffect(() => {
      loadLastDevice().then((stored) => {
        if (!stored) return;
        ble
          .connectToDevice(stored.id)
          .then(() => setConnectedDeviceName(stored.name))
          .catch(() => {
            setReconnectErrorName(stored.name);
            setShowPicker(true);
          });
      });
    }, [ble]);

    useFocusEffect(
      useCallback(() => {
        loadPresets().then(setPresets);
      }, []),
    );

    const handleConnect = useCallback(() => {
      setConnectError(false);
      setReconnectErrorName(null);
      setShowPicker(true);
    }, []);

    const handleScanError = useCallback(() => {
      setShowPicker(false);
      Alert.alert(t('home.connectError.title'), t('home.connectError.message'));
    }, [t]);

    const handleDeviceSelected = useCallback(
      async (device: BleDevice) => {
        setShowPicker(false);
        setConnectError(false);
        setReconnectErrorName(null);
        try {
          await ble.connectToDevice(device.id);
          await saveLastDevice({ id: device.id, name: device.name });
          setConnectedDeviceName(device.name);
        } catch {
          setConnectError(true);
          setShowPicker(true);
        }
      },
      [ble],
    );

    const handlePickerDismiss = useCallback(() => {
      setShowPicker(false);
      setConnectError(false);
      setReconnectErrorName(null);
    }, []);

    const statusLabel =
      connectionState === 'connected'
        ? `● ${t('home.status.connected')} · ${connectedDeviceName ?? ''}`
        : connectionState === 'connecting'
          ? t('home.status.connecting')
          : connectionState === 'scanning'
            ? t('home.status.scanning')
            : t('home.status.disconnected');

    const statusColor =
      connectionState === 'connected'
        ? '#4ade80'
        : connectionState === 'connecting' || connectionState === 'scanning'
          ? '#facc15'
          : '#ef4444';

    const showConnectButton = connectionState === 'disconnected';
    const showPresetGrid = connectionState === 'connecting' || connectionState === 'connected';
    const presetsDisabled = connectionState !== 'connected';

    return (
      <SafeAreaView className="flex-1 bg-[#0f0f1a]">
        <StatusBar barStyle="light-content" />

        {/* Header */}
        <View className="flex-row justify-between items-center px-5 py-3">
          <Text className="text-sm font-semibold" style={{ color: statusColor }}>
            {statusLabel}
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/settings')}
            accessibilityLabel={t('settings.title')}
            testID="settings-button"
          >
            <Text className="text-2xl">⚙️</Text>
          </TouchableOpacity>
        </View>

        {showConnectButton ? (
          <View className="flex-1 justify-center items-center">
            <TouchableOpacity
              className="bg-blue-700 py-5 px-16 rounded-2xl"
              onPress={handleConnect}
              testID="connect-button"
            >
              <Text className="text-white text-xl font-extrabold">{t('home.connectButton')}</Text>
            </TouchableOpacity>
          </View>
        ) : showPresetGrid ? (
          <View className="flex-1 px-4 pb-4 gap-2">
            {presets.map((preset) => {
              const isActive = preset.id === activePresetId;
              const valueLabel =
                preset.type === 'resistance'
                  ? `${preset.value}${t('settings.resistanceUnit')}`
                  : `${preset.value}${t('settings.wattsUnit')}`;
              return (
                <TouchableOpacity
                  key={preset.id}
                  className={`flex-1 rounded-2xl justify-center items-center border ${
                    isActive ? 'bg-blue-700 border-blue-500' : 'bg-[#1e2a3a] border-[#2d3a4a]'
                  }`}
                  onPress={async () => {
                    if (presetsDisabled) return;
                    const command =
                      preset.type === 'resistance'
                        ? buildResistanceCommand(preset.value)
                        : buildPowerCommand(preset.value);
                    try {
                      await ble.writeCommand(command);
                      setActivePresetId(preset.id);
                    } catch {
                      // Command failed — do not update active preset
                    }
                  }}
                  disabled={presetsDisabled}
                  testID={`preset-button-${preset.id}`}
                  accessibilityLabel={preset.name}
                >
                  <Text
                    className={`text-xl font-extrabold ${isActive ? 'text-white' : 'text-slate-200'}`}
                  >
                    {preset.name}
                  </Text>
                  <Text className={`text-sm mt-1 ${isActive ? 'text-blue-200' : 'text-slate-500'}`}>
                    {valueLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true' && (
              <TouchableOpacity
                className="py-3 items-center"
                onPress={() => ble.disconnect()}
                testID="force-disconnect-button"
              >
                <Text className="text-slate-600 text-xs">Force Disconnect (test)</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        <DevicePicker
          visible={showPicker}
          reconnectErrorName={reconnectErrorName}
          connectError={connectError}
          onSelectDevice={handleDeviceSelected}
          onDismiss={handlePickerDismiss}
          onScanError={handleScanError}
        />
      </SafeAreaView>
    );
  }
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: zero errors.

- [ ] **Step 3: Run all tests**

  ```bash
  npm test
  ```

  Expected: all tests pass.

- [ ] **Step 4: Format**

  ```bash
  npm run format
  ```

- [ ] **Step 5: Commit**

  ```bash
  git add app/index.tsx
  git commit -m "feat: integrate DevicePicker into HomeScreen with auto-connect"
  ```

---

## Task 9: Update Maestro E2E flows

**Files:**

- Create: `.maestro/_connect.yaml`
- Create: `.maestro/sheet-dismissed.yaml`
- Modify: `.maestro/connect.yaml`
- Modify: `.maestro/disconnect.yaml`
- Modify: `.maestro/select-preset.yaml`

**Note on `open-settings.yaml` and `edit-preset.yaml`:** These flows launch fresh with `launchApp` (which clears AsyncStorage in the simulator build). They do not pre-seed a `lastDevice`, so auto-connect on mount is a no-op and both flows remain valid without modification.

- [ ] **Step 1: Create reusable connect sub-flow**

  Create `.maestro/_connect.yaml`:

  ```yaml
  # Reusable sub-flow: tap connect button, pick first device, assert connected.
  - tapOn:
      id: 'connect-button'
  - assertVisible:
      id: 'device-picker-sheet'
  - tapOn:
      id: 'device-row-mock-1'
  - assertVisible:
      text: 'VERBONDEN'
  ```

- [ ] **Step 2: Update connect.yaml**

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  - launchApp
  - assertVisible:
      text: 'NIET VERBONDEN'
  - runFlow: .maestro/_connect.yaml
  ```

- [ ] **Step 3: Update disconnect.yaml**

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  - launchApp
  - runFlow: .maestro/_connect.yaml
  - tapOn:
      id: 'force-disconnect-button'
  - assertVisible:
      text: 'NIET VERBONDEN'
  ```

- [ ] **Step 4: Update select-preset.yaml**

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  - launchApp
  - runFlow: .maestro/_connect.yaml
  - assertVisible:
      id: 'preset-button-3'
  - tapOn:
      id: 'preset-button-3'
  - assertVisible:
      id: 'preset-button-3'
  - assertNotVisible:
      id: 'connect-button'
  ```

- [ ] **Step 5: Create sheet-dismissed flow**

  Create `.maestro/sheet-dismissed.yaml`:

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  - launchApp
  - assertVisible:
      text: 'NIET VERBONDEN'
  - tapOn:
      id: 'connect-button'
  - assertVisible:
      id: 'device-picker-sheet'
  - tapOn:
      id: 'device-picker-backdrop'
  - assertNotVisible:
      id: 'device-picker-sheet'
  - assertVisible:
      text: 'NIET VERBONDEN'
  ```

- [ ] **Step 6: Create scan-timeout flow**

  This flow requires the mock to never emit devices. Launch the app with `EXPO_PUBLIC_MOCK_NO_DEVICES=true`.

  Create `.maestro/scan-timeout.yaml`:

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  env:
    EXPO_PUBLIC_MOCK_NO_DEVICES: 'true'
  ---
  - launchApp:
      arguments:
        EXPO_PUBLIC_MOCK_NO_DEVICES: 'true'
  - tapOn:
      id: 'connect-button'
  - assertVisible:
      id: 'device-picker-sheet'
  - assertVisible:
      id: 'retry-scan-button'
  ```

- [ ] **Step 7: Create auto-reconnect-success flow**

  Maestro cannot inject AsyncStorage directly. The workaround: connect via the picker first (which saves `lastDevice`), then relaunch without clearing state, and assert the app connects automatically without showing the picker.

  Create `.maestro/auto-reconnect-success.yaml`:

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  # Step 1: Connect normally so lastDevice is saved to AsyncStorage
  - launchApp:
      clearState: true
  - runFlow: .maestro/_connect.yaml
  # Step 2: Re-launch WITHOUT clearState so AsyncStorage persists
  - stopApp
  - launchApp
  - assertNotVisible:
      id: 'device-picker-sheet'
  - assertVisible:
      text: 'VERBONDEN'
  ```

- [ ] **Step 8: Create auto-reconnect-failure flow**

  Same approach: seed `lastDevice` via a first connect, then relaunch with `EXPO_PUBLIC_MOCK_CONNECT_FAIL=true` so the auto-connect attempt fails.

  Create `.maestro/auto-reconnect-failure.yaml`:

  ```yaml
  appId: nl.diversit.zwifthubcontrol
  ---
  # Step 1: Connect normally so lastDevice is saved
  - launchApp:
      clearState: true
  - runFlow: .maestro/_connect.yaml
  # Step 2: Re-launch with connect failure enabled, state preserved
  - stopApp
  - launchApp:
      arguments:
        EXPO_PUBLIC_MOCK_CONNECT_FAIL: 'true'
  - assertVisible:
      id: 'reconnect-error-banner'
  - assertVisible:
      id: 'device-picker-sheet'
  ```

- [ ] **Step 9: Commit**

  ```bash
  git add .maestro/
  git commit -m "feat: update and add Maestro flows for device picker"
  ```

---

## Task 10: Final check

- [ ] **Step 1: Run all unit tests**

  ```bash
  npm test
  ```

  Expected: all tests pass.

- [ ] **Step 2: Type-check**

  ```bash
  npm run typecheck
  ```

  Expected: zero errors.

- [ ] **Step 3: Format check**

  ```bash
  npm run format:check
  ```

  Expected: no formatting issues. If there are, run `npm run format` and commit.
