# ZwiftHub Control — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone iPhone app in Expo/TypeScript that connects to the Zwift Hub via BLE (FTMS) and lets the user switch between 5 configurable resistance presets with large, easy-to-tap buttons.

**Architecture:** A React Native (Expo managed workflow) app with three screens (Home, Settings list, Preset detail). The BLE layer is hidden behind a `BleService` interface so the real CoreBluetooth implementation and a `MockBleService` (used in Maestro e2e tests) are interchangeable. All user-visible strings go through `i18next`.

**Tech Stack:** Expo SDK 51+, TypeScript, `react-native-ble-plx`, `expo-router`, `@react-native-async-storage/async-storage`, `i18next` + `react-i18next` + `expo-localization`, Jest + `@testing-library/react-native`, Maestro (e2e).

---

## File Map

```
zwifthub-control/
├── app/
│   ├── _layout.tsx                  # Root layout: BleProvider + i18n init + Stack navigator
│   ├── index.tsx                    # Screen 1: Home (presets + connection status)
│   └── settings/
│       ├── _layout.tsx              # Settings stack layout
│       ├── index.tsx                # Screen 2: Preset list
│       └── [id].tsx                 # Screen 3: Preset detail editor
├── src/
│   ├── types.ts                     # Shared types: Preset, PresetType, ConnectionState
│   ├── ble/
│   │   ├── BleService.ts            # Interface only
│   │   ├── RealBleService.ts        # react-native-ble-plx implementation
│   │   ├── MockBleService.ts        # In-memory mock for Maestro / tests
│   │   ├── BleContext.tsx           # React context + useBle() hook
│   │   └── ftms.ts                  # Pure functions: buildResistanceCommand, buildPowerCommand
│   ├── store/
│   │   ├── defaults.ts              # Default 5 presets
│   │   └── presets.ts               # load/save presets via AsyncStorage
│   └── i18n/
│       ├── index.ts                 # i18next init (expo-localization)
│       └── nl.ts                    # Dutch translations
├── __tests__/
│   ├── ble/
│   │   └── ftms.test.ts             # Unit tests: FTMS byte encoding
│   └── store/
│       └── presets.test.ts          # Unit tests: load/save/defaults
└── .maestro/
    ├── connect.yaml
    ├── select-preset.yaml
    ├── disconnect.yaml
    ├── open-settings.yaml
    └── edit-preset.yaml
```

---

## Task 1: Project Initialisation

**Files:**
- Create: `package.json`, `app.json`, `tsconfig.json`, `babel.config.js` (via Expo init)
- Modify: `app.json` (BLE permissions)
- Modify: `.gitignore`

- [ ] **Step 1: Initialise Expo project in the existing repo**

```bash
# Run from /Users/joostdenboer/Projects/diversit/zwifthub-control
npx create-expo-app@latest . --template blank-typescript
```

When prompted about overwriting `.gitignore`, choose to keep existing. If it errors on non-empty dir, run instead:
```bash
npx create-expo-app@latest tmp-expo --template blank-typescript
cp -r tmp-expo/. .
rm -rf tmp-expo
```

- [ ] **Step 2: Install all dependencies**

```bash
npx expo install react-native-ble-plx expo-router @react-native-async-storage/async-storage expo-localization expo-dev-client @react-native-community/slider
npm install i18next react-i18next buffer
npm install --save-dev jest @testing-library/react-native @types/jest jest-expo
```

- [ ] **Step 3: Configure app.json for BLE permissions and expo-router**

Replace the contents of `app.json` with:

```json
{
  "expo": {
    "name": "ZwiftHub Control",
    "slug": "zwifthub-control",
    "version": "1.0.0",
    "orientation": "portrait",
    "scheme": "zwifthub",
    "userInterfaceStyle": "dark",
    "ios": {
      "bundleIdentifier": "nl.diversit.zwifthubcontrol",
      "infoPlist": {
        "NSBluetoothAlwaysUsageDescription": "Deze app gebruikt Bluetooth om je Zwift Hub trainer te bedienen.",
        "NSBluetoothPeripheralUsageDescription": "Deze app gebruikt Bluetooth om je Zwift Hub trainer te bedienen.",
        "UIBackgroundModes": ["bluetooth-central"]
      }
    },
    "plugins": [
      "expo-router",
      [
        "react-native-ble-plx",
        {
          "isBackgroundEnabled": true,
          "modes": ["central"],
          "bluetoothAlwaysPermission": "Deze app gebruikt Bluetooth om je Zwift Hub trainer te bedienen."
        }
      ]
    ],
    "experiments": {
      "typedRoutes": true
    }
  }
}
```

- [ ] **Step 4: Configure Jest in package.json**

Add to `package.json`:

```json
{
  "jest": {
    "preset": "jest-expo",
    "transformIgnorePatterns": [
      "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-ble-plx)"
    ]
  },
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch"
  }
}
```

- [ ] **Step 5: Add .gitignore entries**

Append to `.gitignore`:
```
node_modules/
.expo/
dist/
ios/
android/
*.jks
*.p8
*.p12
*.key
*.mobileprovision
```

- [ ] **Step 6: Verify setup compiles**

```bash
npx tsc --noEmit
```
Expected: no errors (or only "cannot find module" errors for files not yet created — those are fine).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: initialise Expo project with dependencies"
```

---

## Task 2: Shared Types

**Files:**
- Create: `src/types.ts`

- [ ] **Step 1: Create `src/types.ts`**

```typescript
export type PresetType = 'resistance' | 'power';

export type ConnectionState = 'disconnected' | 'scanning' | 'connected';

export interface Preset {
  id: number;        // 1–5
  name: string;
  type: PresetType;
  value: number;     // 0–100 for resistance; 50–500 for power (watts)
}
```

- [ ] **Step 2: Commit**

```bash
git add src/types.ts
git commit -m "feat: add shared types"
```

---

## Task 3: i18n Setup

**Files:**
- Create: `src/i18n/nl.ts`
- Create: `src/i18n/index.ts`

- [ ] **Step 1: Create `src/i18n/nl.ts`**

```typescript
const nl = {
  home: {
    status: {
      connected: 'VERBONDEN',
      disconnected: 'NIET VERBONDEN',
      scanning: 'ZOEKEN...',
    },
    connectButton: 'Verbinden',
    deviceName: 'Zwift Hub',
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
    sliderResistanceMin: '0',
    sliderResistanceMax: '100',
    sliderPowerMin: '50',
    sliderPowerMax: '500',
  },
} as const;

export default nl;
```

- [ ] **Step 2: Create `src/i18n/index.ts`**

```typescript
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import nl from './nl';

i18n
  .use(initReactI18next)
  .init({
    resources: { nl: { translation: nl } },
    lng: Localization.getLocales()[0]?.languageCode ?? 'nl',
    fallbackLng: 'nl',
    interpolation: { escapeValue: false },
  });

export default i18n;
```

- [ ] **Step 3: Commit**

```bash
git add src/i18n/
git commit -m "feat: add i18n with Dutch translations"
```

---

## Task 4: FTMS Encoding (TDD)

**Files:**
- Create: `__tests__/ble/ftms.test.ts`
- Create: `src/ble/ftms.ts`

- [ ] **Step 1: Write the failing tests**

Create `__tests__/ble/ftms.test.ts`:

```typescript
import { buildResistanceCommand, buildPowerCommand } from '../../src/ble/ftms';

describe('buildResistanceCommand', () => {
  it('encodes 0% as wire value 0', () => {
    const cmd = buildResistanceCommand(0);
    expect(cmd[0]).toBe(0x04);       // opcode
    expect(cmd[1]).toBe(0x00);       // low byte of 0
    expect(cmd[2]).toBe(0x00);       // high byte of 0
  });

  it('encodes 50% as wire value 500 (0x01F4)', () => {
    const cmd = buildResistanceCommand(50);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xf4);       // 500 & 0xff
    expect(cmd[2]).toBe(0x01);       // 500 >> 8
  });

  it('encodes 100% as wire value 1000 (0x03E8)', () => {
    const cmd = buildResistanceCommand(100);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xe8);       // 1000 & 0xff
    expect(cmd[2]).toBe(0x03);       // 1000 >> 8
  });

  it('returns a 3-byte Uint8Array', () => {
    expect(buildResistanceCommand(50)).toHaveLength(3);
  });
});

describe('buildPowerCommand', () => {
  it('encodes 200W correctly', () => {
    const cmd = buildPowerCommand(200);
    expect(cmd[0]).toBe(0x05);       // opcode
    expect(cmd[1]).toBe(0xc8);       // 200 & 0xff
    expect(cmd[2]).toBe(0x00);       // 200 >> 8
  });

  it('encodes 500W correctly', () => {
    const cmd = buildPowerCommand(500);
    expect(cmd[0]).toBe(0x05);
    expect(cmd[1]).toBe(0xf4);       // 500 & 0xff
    expect(cmd[2]).toBe(0x01);       // 500 >> 8
  });

  it('returns a 3-byte Uint8Array', () => {
    expect(buildPowerCommand(200)).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
npm test -- __tests__/ble/ftms.test.ts
```
Expected: `Cannot find module '../../src/ble/ftms'`

- [ ] **Step 3: Implement `src/ble/ftms.ts`**

```typescript
/**
 * Builds the FTMS Control Point byte sequence for Set Target Resistance Level (opcode 0x04).
 * @param resistancePercent - 0 to 100 (the app's internal scale)
 * Wire format: uint16 little-endian in units of 0.1%, so multiply by 10.
 */
export function buildResistanceCommand(resistancePercent: number): Uint8Array {
  const wireValue = Math.round(resistancePercent * 10); // 0–1000
  return new Uint8Array([
    0x04,
    wireValue & 0xff,
    (wireValue >> 8) & 0xff,
  ]);
}

/**
 * Builds the FTMS Control Point byte sequence for Set Target Power (opcode 0x05).
 * @param watts - target power in watts (50–500)
 * Wire format: int16 little-endian in watts.
 */
export function buildPowerCommand(watts: number): Uint8Array {
  return new Uint8Array([
    0x05,
    watts & 0xff,
    (watts >> 8) & 0xff,
  ]);
}
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
npm test -- __tests__/ble/ftms.test.ts
```
Expected: 7 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/ble/ftms.ts __tests__/ble/ftms.test.ts
git commit -m "feat: FTMS command encoding with unit tests"
```

---

## Task 5: Preset Storage (TDD)

**Files:**
- Create: `src/store/defaults.ts`
- Create: `src/store/presets.ts`
- Create: `__tests__/store/presets.test.ts`

- [ ] **Step 1: Create `src/store/defaults.ts`**

```typescript
import { Preset } from '../types';

export const DEFAULT_PRESETS: Preset[] = [
  { id: 1, name: 'Heel makkelijk', type: 'resistance', value: 20 },
  { id: 2, name: 'Makkelijk',      type: 'resistance', value: 35 },
  { id: 3, name: 'Normaal',        type: 'resistance', value: 50 },
  { id: 4, name: 'Zwaar',          type: 'resistance', value: 65 },
  { id: 5, name: 'Zwaarder',       type: 'resistance', value: 80 },
];
```

- [ ] **Step 2: Write failing tests**

Create `__tests__/store/presets.test.ts`:

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadPresets, savePresets } from '../../src/store/presets';
import { DEFAULT_PRESETS } from '../../src/store/defaults';
import { Preset } from '../../src/types';

// AsyncStorage is auto-mocked by jest-expo
beforeEach(() => {
  jest.clearAllMocks();
});

describe('loadPresets', () => {
  it('returns default presets when storage is empty', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    const presets = await loadPresets();
    expect(presets).toEqual(DEFAULT_PRESETS);
  });

  it('returns stored presets when they exist', async () => {
    const stored: Preset[] = [
      { id: 1, name: 'Custom', type: 'power', value: 200 },
      ...DEFAULT_PRESETS.slice(1),
    ];
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(stored));
    const presets = await loadPresets();
    expect(presets[0].name).toBe('Custom');
    expect(presets[0].type).toBe('power');
  });
});

describe('savePresets', () => {
  it('persists presets as JSON', async () => {
    await savePresets(DEFAULT_PRESETS);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      'presets',
      JSON.stringify(DEFAULT_PRESETS)
    );
  });
});
```

- [ ] **Step 3: Run tests — expect FAIL**

```bash
npm test -- __tests__/store/presets.test.ts
```
Expected: `Cannot find module '../../src/store/presets'`

- [ ] **Step 4: Implement `src/store/presets.ts`**

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Preset } from '../types';
import { DEFAULT_PRESETS } from './defaults';

const STORAGE_KEY = 'presets';

export async function loadPresets(): Promise<Preset[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return DEFAULT_PRESETS;
  return JSON.parse(raw) as Preset[];
}

export async function savePresets(presets: Preset[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
```

- [ ] **Step 5: Run tests — expect PASS**

```bash
npm test -- __tests__/store/presets.test.ts
```
Expected: 3 tests passing.

- [ ] **Step 6: Commit**

```bash
git add src/store/ __tests__/store/
git commit -m "feat: preset storage with AsyncStorage and unit tests"
```

---

## Task 6: BleService Interface, MockBleService, and Context

**Files:**
- Create: `src/ble/BleService.ts`
- Create: `src/ble/MockBleService.ts`
- Create: `src/ble/BleContext.tsx`

- [ ] **Step 1: Create `src/ble/BleService.ts`**

```typescript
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
  onConnectionStateChange(
    callback: (state: ConnectionState) => void
  ): () => void;
}
```

- [ ] **Step 2: Create `src/ble/MockBleService.ts`**

```typescript
import { BleService } from './BleService';
import { ConnectionState } from '../types';

export class MockBleService implements BleService {
  private listeners: Array<(state: ConnectionState) => void> = [];
  private state: ConnectionState = 'disconnected';

  /** Call this from Maestro flows or tests to simulate state changes. */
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
    // No-op in mock — command is accepted silently
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    // Immediately emit current state so subscribers get initial value
    callback(this.state);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
```

- [ ] **Step 3: Create `src/ble/BleContext.tsx`**

```typescript
import React, { createContext, useContext } from 'react';
import { BleService } from './BleService';
import { MockBleService } from './MockBleService';

const BleContext = createContext<BleService | null>(null);

export function useBle(): BleService {
  const service = useContext(BleContext);
  if (!service) throw new Error('useBle must be used within BleProvider');
  return service;
}

export const BleProvider: React.FC<{
  service: BleService;
  children: React.ReactNode;
}> = ({ service, children }) => (
  <BleContext.Provider value={service}>{children}</BleContext.Provider>
);

/** Resolve which service to use based on build-time env var. */
export function createBleService(): BleService {
  if (process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true') {
    return new MockBleService();
  }
  // RealBleService imported lazily to avoid crashing in simulator/mock builds
  const { RealBleService } = require('./RealBleService');
  return new RealBleService();
}
```

- [ ] **Step 4: Commit**

```bash
git add src/ble/BleService.ts src/ble/MockBleService.ts src/ble/BleContext.tsx
git commit -m "feat: BleService interface, MockBleService, and context provider"
```

---

## Task 7: App Navigation Skeleton

**Files:**
- Create: `app/_layout.tsx`
- Create: `app/index.tsx` (stub)
- Create: `app/settings/_layout.tsx`
- Create: `app/settings/index.tsx` (stub)
- Create: `app/settings/[id].tsx` (stub)

- [ ] **Step 1: Create `app/_layout.tsx`**

```typescript
import '../src/i18n'; // initialise i18n before any component renders
import React from 'react';
import { Stack } from 'expo-router';
import { BleProvider, createBleService } from '../src/ble/BleContext';

const bleService = createBleService();

export default function RootLayout() {
  return (
    <BleProvider service={bleService}>
      <Stack screenOptions={{ headerShown: false }} />
    </BleProvider>
  );
}
```

- [ ] **Step 2: Create `app/index.tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';

export default function HomeScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: '#0f0f1a' }}>
      <Text style={{ color: '#fff' }}>Home</Text>
    </View>
  );
}
```

- [ ] **Step 3: Create `app/settings/_layout.tsx`**

```typescript
import React from 'react';
import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

- [ ] **Step 4: Create `app/settings/index.tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';

export default function SettingsScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: '#0f0f1a' }}>
      <Text style={{ color: '#fff' }}>Settings</Text>
    </View>
  );
}
```

- [ ] **Step 5: Create `app/settings/[id].tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

export default function PresetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: '#0f0f1a' }}>
      <Text style={{ color: '#fff' }}>Preset {id}</Text>
    </View>
  );
}
```

- [ ] **Step 6: Verify the app starts without errors**

```bash
npx expo start
```
Open on simulator. Expected: white/dark screen showing "Home". No red error overlay.

- [ ] **Step 7: Commit**

```bash
git add app/
git commit -m "feat: app navigation skeleton with BleProvider and i18n init"
```

---

## Task 8: Home Screen — Connection UI

**Files:**
- Modify: `app/index.tsx`

- [ ] **Step 1: Implement the full Home screen**

Replace `app/index.tsx`:

```typescript
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useBle } from '../src/ble/BleContext';
import { loadPresets, savePresets } from '../src/store/presets';
import { buildResistanceCommand, buildPowerCommand } from '../src/ble/ftms';
import { ConnectionState, Preset } from '../src/types';

export default function HomeScreen() {
  const { t } = useTranslation();
  const ble = useBle();
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<number | null>(null);

  useEffect(() => {
    loadPresets().then(setPresets);
    const unsubscribe = ble.onConnectionStateChange(setConnectionState);
    return unsubscribe;
  }, [ble]);

  const handleConnect = useCallback(async () => {
    await ble.connect();
  }, [ble]);

  const handleSelectPreset = useCallback(async (preset: Preset) => {
    if (connectionState !== 'connected') return;
    const command =
      preset.type === 'resistance'
        ? buildResistanceCommand(preset.value)
        : buildPowerCommand(preset.value);
    await ble.writeCommand(command);
    setActivePresetId(preset.id);
  }, [ble, connectionState]);

  const statusLabel =
    connectionState === 'connected'
      ? `● ${t('home.status.connected')} · ${t('home.deviceName')}`
      : connectionState === 'scanning'
      ? t('home.status.scanning')
      : t('home.status.disconnected');

  const statusColor =
    connectionState === 'connected' ? '#4ade80' :
    connectionState === 'scanning'  ? '#facc15' : '#ef4444';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        <TouchableOpacity
          onPress={() => router.push('/settings')}
          accessibilityLabel="Instellingen"
          testID="settings-button"
        >
          <Text style={styles.gearIcon}>⚙️</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {connectionState === 'disconnected' ? (
        <View style={styles.centeredContent}>
          <TouchableOpacity
            style={styles.connectButton}
            onPress={handleConnect}
            testID="connect-button"
          >
            <Text style={styles.connectButtonText}>{t('home.connectButton')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.presetsContainer}>
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            const valueLabel =
              preset.type === 'resistance'
                ? `${preset.value}${t('settings.resistanceUnit')}`
                : `${preset.value}${t('settings.wattsUnit')}`;
            return (
              <TouchableOpacity
                key={preset.id}
                style={[styles.presetButton, isActive && styles.presetButtonActive]}
                onPress={() => handleSelectPreset(preset)}
                disabled={connectionState !== 'connected'}
                testID={`preset-button-${preset.id}`}
                accessibilityLabel={preset.name}
              >
                <Text style={[styles.presetName, isActive && styles.presetNameActive]}>
                  {preset.name}
                </Text>
                <Text style={[styles.presetValue, isActive && styles.presetValueActive]}>
                  {valueLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#0f0f1a' },
  header:             { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  statusText:         { fontSize: 13, fontWeight: '600' },
  gearIcon:           { fontSize: 22 },
  centeredContent:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  connectButton:      { backgroundColor: '#1d4ed8', paddingVertical: 20, paddingHorizontal: 60, borderRadius: 16 },
  connectButtonText:  { color: '#fff', fontSize: 20, fontWeight: '800' },
  presetsContainer:   { flex: 1, paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
  presetButton:       { flex: 1, backgroundColor: '#1e2a3a', borderWidth: 1, borderColor: '#2d3a4a', borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  presetButtonActive: { backgroundColor: '#1d4ed8', borderColor: '#3b82f6' },
  presetName:         { color: '#e2e8f0', fontSize: 20, fontWeight: '800' },
  presetNameActive:   { color: '#fff' },
  presetValue:        { color: '#64748b', fontSize: 14, marginTop: 4 },
  presetValueActive:  { color: '#bfdbfe' },
});
```

- [ ] **Step 2: Verify on simulator**

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start
```

Open in iOS simulator. Expected:
- "NIET VERBONDEN" in red at top right, gear icon top right
- Large "Verbinden" button in centre
- Tap Verbinden → status turns yellow "ZOEKEN..." → turns green "● VERBONDEN · Zwift Hub"
- 5 preset buttons appear
- Tap "Normaal" → button turns blue

- [ ] **Step 3: Commit**

```bash
git add app/index.tsx
git commit -m "feat: home screen with connection status and preset buttons"
```

---

## Task 9: Settings List Screen

**Files:**
- Modify: `app/settings/index.tsx`

- [ ] **Step 1: Implement Settings list screen**

Replace `app/settings/index.tsx`:

```typescript
import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, FlatList, StyleSheet, SafeAreaView,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { loadPresets } from '../../src/store/presets';
import { Preset } from '../../src/types';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<Preset[]>([]);

  useEffect(() => { loadPresets().then(setPresets); }, []);

  const valueLabel = (p: Preset) =>
    p.type === 'resistance'
      ? `${p.value}${t('settings.resistanceUnit')} ${t('settings.presetTypes.resistance')}`
      : `${p.value}${t('settings.wattsUnit')} ${t('settings.presetTypes.power')}`;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="back-button">
          <Text style={styles.back}>{t('settings.back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('settings.title')}</Text>
        <View style={{ width: 48 }} />
      </View>
      <FlatList
        data={presets}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push(`/settings/${item.id}`)}
            testID={`preset-row-${item.id}`}
          >
            <View>
              <Text style={styles.rowName}>{item.name}</Text>
              <Text style={styles.rowValue}>{valueLabel(item)}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f1a' },
  header:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14 },
  back:      { color: '#60a5fa', fontSize: 16 },
  title:     { color: '#e2e8f0', fontSize: 17, fontWeight: '700' },
  list:      { paddingHorizontal: 16, gap: 8, paddingTop: 8 },
  row:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e2a3a', borderRadius: 12, padding: 16 },
  rowName:   { color: '#e2e8f0', fontSize: 16, fontWeight: '700' },
  rowValue:  { color: '#64748b', fontSize: 13, marginTop: 2 },
  chevron:   { color: '#475569', fontSize: 22 },
});
```

- [ ] **Step 2: Verify on simulator**

Open simulator, tap gear icon → settings list shows 5 presets with name and value. Tap "Terug" → returns to home. Tap a preset row → navigates to stub detail screen.

- [ ] **Step 3: Commit**

```bash
git add app/settings/index.tsx
git commit -m "feat: settings list screen"
```

---

## Task 10: Preset Detail Screen

**Files:**
- Modify: `app/settings/[id].tsx`

- [ ] **Step 1: Implement Preset detail screen**

Replace `app/settings/[id].tsx`:

```typescript
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, SafeAreaView, Switch,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { loadPresets, savePresets } from '../../src/store/presets';
import { Preset, PresetType } from '../../src/types';
```

Continue `app/settings/[id].tsx`:

```typescript
export default function PresetDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [preset, setPreset] = useState<Preset | null>(null);
  const [allPresets, setAllPresets] = useState<Preset[]>([]);

  useEffect(() => {
    loadPresets().then((ps) => {
      setAllPresets(ps);
      setPreset(ps.find((p) => p.id === Number(id)) ?? null);
    });
  }, [id]);

  const handleBack = useCallback(async () => {
    if (!preset) { router.back(); return; }
    const updated = allPresets.map((p) => (p.id === preset.id ? preset : p));
    await savePresets(updated);
    router.back();
  }, [preset, allPresets]);

  if (!preset) return null;

  const isResistance = preset.type === 'resistance';
  const sliderMin = isResistance ? 0 : 50;
  const sliderMax = isResistance ? 100 : 500;
  const sliderStep = isResistance ? 1 : 5;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} testID="detail-back-button">
          <Text style={styles.back}>{t('settings.back')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* Name */}
        <Text style={styles.label}>{t('presetDetail.namePlaceholder')}</Text>
        <TextInput
          style={styles.input}
          value={preset.name}
          onChangeText={(name) => setPreset({ ...preset, name })}
          placeholderTextColor="#475569"
          testID="preset-name-input"
        />

        {/* Type toggle */}
        <View style={styles.typeRow}>
          <Text style={[styles.typeLabel, !isResistance && styles.typeLabelDim]}>
            {t('settings.presetTypes.resistance')}
          </Text>
          <Switch
            value={!isResistance}
            onValueChange={(isPower) =>
              setPreset({
                ...preset,
                type: (isPower ? 'power' : 'resistance') as PresetType,
                value: isPower ? 200 : 50,
              })
            }
            testID="type-switch"
          />
          <Text style={[styles.typeLabel, isResistance && styles.typeLabelDim]}>
            {t('settings.presetTypes.power')}
          </Text>
        </View>

        {/* Value */}
        <Text style={styles.valueDisplay}>
          {preset.value}{isResistance ? t('settings.resistanceUnit') : t('settings.wattsUnit')}
        </Text>
        <Slider
          style={styles.slider}
          minimumValue={sliderMin}
          maximumValue={sliderMax}
          step={sliderStep}
          value={preset.value}
          onValueChange={(value) => setPreset({ ...preset, value: Math.round(value) })}
          minimumTrackTintColor="#3b82f6"
          maximumTrackTintColor="#1e3a5f"
          thumbTintColor="#60a5fa"
          testID="value-slider"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#0f0f1a' },
  header:       { paddingHorizontal: 20, paddingVertical: 14 },
  back:         { color: '#60a5fa', fontSize: 16 },
  content:      { flex: 1, paddingHorizontal: 24, paddingTop: 16, gap: 16 },
  label:        { color: '#94a3b8', fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  input:        { backgroundColor: '#1e2a3a', color: '#e2e8f0', fontSize: 18, fontWeight: '700', borderRadius: 10, padding: 14 },
  typeRow:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeLabel:    { color: '#e2e8f0', fontSize: 15, fontWeight: '600' },
  typeLabelDim: { color: '#475569' },
  valueDisplay: { color: '#60a5fa', fontSize: 48, fontWeight: '900', textAlign: 'center' },
  slider:       { width: '100%', height: 40 },
});
```

- [ ] **Step 2: Verify on simulator**

Navigate to a preset detail. Expected: name editable, type toggle works, slider adjusts value. Tapping back saves and returns to settings list with updated value.

- [ ] **Step 3: Commit**

```bash
git add app/settings/
git commit -m "feat: preset detail screen with name, type toggle, and value slider"
```

---

## Task 11: RealBleService

**Files:**
- Create: `src/ble/RealBleService.ts`

- [ ] **Step 1: Create `src/ble/RealBleService.ts`**

```typescript
import { BleManager, Device, State } from 'react-native-ble-plx';
import { BleService } from './BleService';
import { ConnectionState } from '../types';
import { Buffer } from 'buffer';

// Full 128-bit UUIDs required by react-native-ble-plx
const FTMS_SERVICE_UUID    = '00001826-0000-1000-8000-00805f9b34fb';
const CONTROL_POINT_UUID   = '00002ad9-0000-1000-8000-00805f9b34fb';

export class RealBleService implements BleService {
  private manager = new BleManager();
  private device: Device | null = null;
  private listeners: Array<(state: ConnectionState) => void> = [];

  private emit(state: ConnectionState) {
    this.listeners.forEach((cb) => cb(state));
  }

  async connect(): Promise<void> {
    // Request BLE permission (iOS 13+: system prompt on first use)
    const bleState = await this.manager.state();
    if (bleState !== State.PoweredOn) {
      throw new Error('Bluetooth is niet ingeschakeld.');
    }

    this.emit('scanning');

    return new Promise((resolve, reject) => {
      this.manager.startDeviceScan(
        [FTMS_SERVICE_UUID],
        null,
        async (error, scannedDevice) => {
          if (error) {
            this.emit('disconnected');
            reject(error);
            return;
          }
          if (!scannedDevice) return;

          this.manager.stopDeviceScan();
          try {
            this.device = await scannedDevice.connect();
            await this.device.discoverAllServicesAndCharacteristics();

            // Monitor disconnection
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
        }
      );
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
      base64
    );
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    this.listeners.push(callback);
    callback(this.device ? 'connected' : 'disconnected');
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
```

- [ ] **Step 2: Add Buffer polyfill shim**

Create `src/shim.ts`:
```typescript
import { Buffer } from 'buffer';
global.Buffer = Buffer;
```

Import it at the top of `app/_layout.tsx` (before any other imports):
```typescript
import '../src/shim';
```

- [ ] **Step 3: Commit**

```bash
git add src/ble/RealBleService.ts
git commit -m "feat: RealBleService using react-native-ble-plx and FTMS protocol"
```

---

## Task 12: Maestro E2E Tests

**Files:**
- Create: `.maestro/connect.yaml`
- Create: `.maestro/select-preset.yaml`
- Create: `.maestro/disconnect.yaml`
- Create: `.maestro/open-settings.yaml`
- Create: `.maestro/edit-preset.yaml`

- [ ] **Step 1: Install Maestro CLI**

```bash
curl -Ls "https://get.maestro.mobile.dev" | bash
```

Verify:
```bash
maestro --version
```

- [ ] **Step 2: Build the Maestro test app (simulator)**

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo run:ios --simulator
```

This installs a development build with the MockBleService on your iOS simulator.

- [ ] **Step 3: Create `.maestro/connect.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- assertVisible:
    text: "NIET VERBONDEN"
- tapOn:
    id: "connect-button"
- assertVisible:
    text: "VERBONDEN"
```

- [ ] **Step 4: Create `.maestro/select-preset.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: "connect-button"
- assertVisible:
    text: "VERBONDEN"
- tapOn:
    id: "preset-button-3"
- assertVisible:
    text: "Normaal"
```

- [ ] **Step 5: Add Force Disconnect button to Home screen (mock builds only)**

In `app/index.tsx`, add this inside the connected state block, below the presets container:

```typescript
{process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true' && connectionState === 'connected' && (
  <TouchableOpacity
    style={{ padding: 12, alignItems: 'center' }}
    onPress={() => ble.disconnect()}
    testID="force-disconnect-button"
  >
    <Text style={{ color: '#475569', fontSize: 12 }}>Force Disconnect (test)</Text>
  </TouchableOpacity>
)}
```

- [ ] **Step 6: Create `.maestro/disconnect.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: "connect-button"
- assertVisible:
    text: "VERBONDEN"
- tapOn:
    id: "force-disconnect-button"
- assertVisible:
    text: "NIET VERBONDEN"
```

- [ ] **Step 7: Create `.maestro/open-settings.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: "settings-button"
- assertVisible:
    text: "Instellingen"
- assertVisible:
    id: "preset-row-1"
- assertVisible:
    id: "preset-row-5"
- tapOn:
    id: "back-button"
- assertVisible:
    text: "NIET VERBONDEN"
```

- [ ] **Step 8: Create `.maestro/edit-preset.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: "settings-button"
- tapOn:
    id: "preset-row-1"
- assertVisible:
    id: "preset-name-input"
- clearText:
    id: "preset-name-input"
- inputText:
    text: "Super Easy"
- tapOn:
    id: "detail-back-button"
- assertVisible:
    text: "Super Easy"
```

- [ ] **Step 9: Run the flows**

```bash
maestro test .maestro/connect.yaml
maestro test .maestro/open-settings.yaml
maestro test .maestro/edit-preset.yaml
maestro test .maestro/select-preset.yaml
```

All 4 flows expected to pass. (Disconnect flow requires optional manual verification.)

- [ ] **Step 10: Commit**

```bash
git add .maestro/
git commit -m "feat: Maestro e2e flows for connect, presets, settings, and edit"
```

---

## Task 13: iOS Development Build for Physical Device

**Files:** none (build configuration only)

- [ ] **Step 1: Connect iPhone via USB and trust the Mac**

On iPhone: Settings → General → VPN & Device Management → trust the developer certificate after build.

- [ ] **Step 2: Build and install on physical device**

```bash
npx expo run:ios --device
```

Select your iPhone when prompted.

- [ ] **Step 3: Verify BLE permissions prompt**

On first launch, iOS shows a Bluetooth permission dialog. Accept it.

- [ ] **Step 4: Manual BLE test with Zwift Hub**

1. Turn on Zwift Hub (pedal briefly or power on)
2. Tap "Verbinden" → status turns green with "Zwift Hub"
3. Tap "Heel makkelijk" → trainer should feel noticeably easier
4. Tap "Zwaarder" → trainer should feel significantly harder
5. Tap "Normaal" → trainer returns to mid resistance

- [ ] **Step 5: Commit build artifacts if any generated config changed**

```bash
git add app.json
git commit -m "chore: finalise iOS build configuration"
```

---

## All Tests

Run all unit tests at any point:

```bash
npm test
```

Expected: 10 tests passing (7 FTMS encoding + 3 preset storage).

Run all Maestro flows:

```bash
maestro test .maestro/
```
