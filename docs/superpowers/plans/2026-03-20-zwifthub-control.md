# ZwiftHub Control — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone iPhone app in Expo/TypeScript that connects to the Zwift Hub via BLE (FTMS) and lets the user switch between 5 configurable resistance presets with large, easy-to-tap buttons.

**Architecture:** A React Native (Expo managed workflow) app with three screens (Home, Settings list, Preset detail). The BLE layer is hidden behind a `BleService` interface so the real CoreBluetooth implementation and a `MockBleService` (used in Maestro e2e tests) are interchangeable. All user-visible strings go through `i18next`. Styling uses NativeWind (Tailwind utility classes in React Native). UI primitives use React Native Reusables (Radix-UI-inspired headless components).

**Tech Stack:** Expo SDK 51+, TypeScript, `react-native-ble-plx`, `expo-router`, `@react-native-async-storage/async-storage`, `i18next` + `react-i18next` + `expo-localization`, NativeWind v4 + Tailwind CSS v3, React Native Reusables, Jest + `@testing-library/react-native`, Maestro (e2e), Prettier.

> **Note:** Standard Radix UI and Tailwind CSS are web-only. NativeWind and React Native Reusables are the React Native equivalents with the same developer experience.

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
├── components/
│   └── ui/
│       └── switch.tsx               # React Native Reusables Switch component
├── lib/
│   └── utils.ts                     # cn() helper from React Native Reusables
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
├── .maestro/
│   ├── connect.yaml
│   ├── select-preset.yaml
│   ├── disconnect.yaml
│   ├── open-settings.yaml
│   └── edit-preset.yaml
├── global.css                       # Tailwind entry point for NativeWind
├── tailwind.config.js               # NativeWind/Tailwind configuration
├── metro.config.js                  # Metro bundler with NativeWind preset
├── nativewind-env.d.ts              # TypeScript types for className prop
└── .prettierrc                      # Prettier configuration
```

---

## Task 1: Project Initialisation

**Files:**

- Create: `package.json`, `app.json`, `tsconfig.json`, `babel.config.js` (via Expo init)
- Modify: `app.json` (BLE permissions + expo-router)
- Modify: `.gitignore`

- [ ] **Step 1: Initialise Expo project in the existing repo**

```bash
# Run from /Users/joostdenboer/Projects/diversit/zwifthub-control
npx create-expo-app@latest . --template blank-typescript
```

When prompted about overwriting `.gitignore`, keep existing. If it errors on non-empty dir:

```bash
npx create-expo-app@latest tmp-expo --template blank-typescript
cp -r tmp-expo/. .
rm -rf tmp-expo
```

- [ ] **Step 2: Install all dependencies**

```bash
npx expo install \
  react-native-ble-plx \
  expo-router \
  @react-native-async-storage/async-storage \
  expo-localization \
  expo-dev-client \
  @react-native-community/slider

npm install \
  nativewind@^4.0.0 \
  i18next \
  react-i18next \
  buffer \
  class-variance-authority \
  clsx \
  tailwind-merge

npm install --save-dev \
  tailwindcss@^3.3.0 \
  jest \
  @testing-library/react-native \
  @types/jest \
  jest-expo \
  prettier
```

- [ ] **Step 3: Configure app.json**

Replace `app.json`:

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
      "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-ble-plx|nativewind)"
    ]
  },
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "typecheck": "tsc --noEmit",
    "format": "prettier --write \"**/*.{ts,tsx,js,jsx,json,css,md}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,js,jsx,json,css,md}\""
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

- [ ] **Step 6: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors (or only "cannot find module" for files not yet created — fine at this stage).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: initialise Expo project with all dependencies"
```

---

## Task 2: Prettier Configuration

**Files:**

- Create: `.prettierrc`
- Create: `.prettierignore`

- [ ] **Step 1: Create `.prettierrc`**

```json
{
  "semi": true,
  "singleQuote": true,
  "printWidth": 100,
  "trailingComma": "all",
  "tabWidth": 2
}
```

- [ ] **Step 2: Create `.prettierignore`**

```
node_modules/
.expo/
dist/
ios/
android/
.superpowers/
```

- [ ] **Step 3: Run formatter on existing files**

```bash
npm run format
```

Expected: formats `app.json`, `package.json`, etc. — no errors.

- [ ] **Step 4: Verify format check passes**

```bash
npm run format:check
```

Expected: all files pass.

- [ ] **Step 5: Commit**

```bash
git add .prettierrc .prettierignore
git commit -m "chore: add Prettier configuration and scripts"
```

---

## Task 3: NativeWind Configuration

**Files:**

- Create: `tailwind.config.js`
- Create: `global.css`
- Create: `metro.config.js`
- Modify: `babel.config.js`
- Create: `nativewind-env.d.ts`

- [ ] **Step 1: Create `tailwind.config.js`**

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

- [ ] **Step 2: Create `global.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 3: Create `metro.config.js`**

```js
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);
module.exports = withNativeWind(config, { input: './global.css' });
```

- [ ] **Step 4: Update `babel.config.js`**

Replace the contents:

```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
```

- [ ] **Step 5: Create `nativewind-env.d.ts`**

```typescript
/// <reference types="nativewind/types" />
```

- [ ] **Step 6: Commit**

```bash
git add tailwind.config.js global.css metro.config.js babel.config.js nativewind-env.d.ts
git commit -m "feat: configure NativeWind v4 with Tailwind CSS v3"
```

---

## Task 4: React Native Reusables Setup

**Files:**

- Create: `lib/utils.ts`
- Create: `components/ui/switch.tsx`

- [ ] **Step 1: Initialise React Native Reusables**

```bash
npx @react-native-reusables/cli@latest init
```

This creates `lib/utils.ts` with the `cn()` helper. Accept all prompts.

- [ ] **Step 2: Add the Switch component**

```bash
npx @react-native-reusables/cli@latest add switch
```

This creates `components/ui/switch.tsx`.

- [ ] **Step 3: Verify `lib/utils.ts` exists and contains `cn()`**

The file should look like:

```typescript
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

If it doesn't (CLI version differences), create it manually with the content above.

- [ ] **Step 4: Run format check**

```bash
npm run format:check
```

If it fails (generated files don't match Prettier config), run:

```bash
npm run format
```

- [ ] **Step 5: Commit**

```bash
git add lib/ components/
git commit -m "feat: add React Native Reusables with Switch component"
```

---

## Task 5: Shared Types

**Files:**

- Create: `src/types.ts`

- [ ] **Step 1: Create `src/types.ts`**

```typescript
export type PresetType = 'resistance' | 'power';

export type ConnectionState = 'disconnected' | 'scanning' | 'connected';

export interface Preset {
  id: number; // 1–5
  name: string;
  type: PresetType;
  value: number; // 0–100 for resistance; 50–500 for power (watts)
}
```

- [ ] **Step 2: Commit**

```bash
git add src/types.ts
git commit -m "feat: add shared types"
```

---

## Task 6: i18n Setup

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

i18n.use(initReactI18next).init({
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

## Task 7: FTMS Encoding (TDD)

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
    expect(cmd[0]).toBe(0x04); // opcode
    expect(cmd[1]).toBe(0x00); // low byte of 0
    expect(cmd[2]).toBe(0x00); // high byte of 0
  });

  it('encodes 50% as wire value 500 (0x01F4)', () => {
    const cmd = buildResistanceCommand(50);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xf4); // 500 & 0xff
    expect(cmd[2]).toBe(0x01); // 500 >> 8
  });

  it('encodes 100% as wire value 1000 (0x03E8)', () => {
    const cmd = buildResistanceCommand(100);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xe8); // 1000 & 0xff
    expect(cmd[2]).toBe(0x03); // 1000 >> 8
  });

  it('returns a 3-byte Uint8Array', () => {
    expect(buildResistanceCommand(50)).toHaveLength(3);
  });
});

describe('buildPowerCommand', () => {
  it('encodes 200W correctly', () => {
    const cmd = buildPowerCommand(200);
    expect(cmd[0]).toBe(0x05); // opcode
    expect(cmd[1]).toBe(0xc8); // 200 & 0xff
    expect(cmd[2]).toBe(0x00); // 200 >> 8
  });

  it('encodes 500W correctly', () => {
    const cmd = buildPowerCommand(500);
    expect(cmd[0]).toBe(0x05);
    expect(cmd[1]).toBe(0xf4); // 500 & 0xff
    expect(cmd[2]).toBe(0x01); // 500 >> 8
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
 * @param resistancePercent - 0 to 100 (app's internal scale)
 * Wire format: uint16 little-endian in units of 0.1%, so multiply by 10.
 */
export function buildResistanceCommand(resistancePercent: number): Uint8Array {
  const wireValue = Math.round(resistancePercent * 10); // 0–1000
  return new Uint8Array([0x04, wireValue & 0xff, (wireValue >> 8) & 0xff]);
}

/**
 * Builds the FTMS Control Point byte sequence for Set Target Power (opcode 0x05).
 * @param watts - target power in watts (50–500)
 * Wire format: int16 little-endian in watts.
 */
export function buildPowerCommand(watts: number): Uint8Array {
  return new Uint8Array([0x05, watts & 0xff, (watts >> 8) & 0xff]);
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

## Task 8: Preset Storage (TDD)

**Files:**

- Create: `src/store/defaults.ts`
- Create: `src/store/presets.ts`
- Create: `__tests__/store/presets.test.ts`

- [ ] **Step 1: Create `src/store/defaults.ts`**

```typescript
import { Preset } from '../types';

export const DEFAULT_PRESETS: Preset[] = [
  { id: 1, name: 'Heel makkelijk', type: 'resistance', value: 20 },
  { id: 2, name: 'Makkelijk', type: 'resistance', value: 35 },
  { id: 3, name: 'Normaal', type: 'resistance', value: 50 },
  { id: 4, name: 'Zwaar', type: 'resistance', value: 65 },
  { id: 5, name: 'Zwaarder', type: 'resistance', value: 80 },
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
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('presets', JSON.stringify(DEFAULT_PRESETS));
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

## Task 9: BleService Interface, MockBleService, and Context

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
  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void;
}
```

- [ ] **Step 2: Create `src/ble/MockBleService.ts`**

```typescript
import { BleService } from './BleService';
import { ConnectionState } from '../types';

export class MockBleService implements BleService {
  private listeners: Array<(state: ConnectionState) => void> = [];
  private state: ConnectionState = 'disconnected';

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
}> = ({ service, children }) => <BleContext.Provider value={service}>{children}</BleContext.Provider>;

export function createBleService(): BleService {
  if (process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true') {
    return new MockBleService();
  }
  // Lazy import avoids crashing in simulator/mock builds
  const { RealBleService } = require('./RealBleService');
  return new RealBleService();
}
```

- [ ] **Step 4: Commit**

```bash
git add src/ble/
git commit -m "feat: BleService interface, MockBleService, and context provider"
```

---

## Task 10: App Navigation Skeleton

**Files:**

- Create: `app/_layout.tsx`
- Create: `app/index.tsx` (stub)
- Create: `app/settings/_layout.tsx`
- Create: `app/settings/index.tsx` (stub)
- Create: `app/settings/[id].tsx` (stub)
- Create: `src/shim.ts`

- [ ] **Step 1: Create `src/shim.ts` (Buffer polyfill)**

```typescript
import { Buffer } from 'buffer';
global.Buffer = Buffer;
```

- [ ] **Step 2: Create `app/_layout.tsx`**

```typescript
import '../src/shim';
import '../global.css';
import '../src/i18n';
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

- [ ] **Step 3: Create `app/index.tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';

export default function HomeScreen() {
  return (
    <View className="flex-1 bg-[#0f0f1a]">
      <Text className="text-white">Home</Text>
    </View>
  );
}
```

- [ ] **Step 4: Create `app/settings/_layout.tsx`**

```typescript
import React from 'react';
import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

- [ ] **Step 5: Create `app/settings/index.tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';

export default function SettingsScreen() {
  return (
    <View className="flex-1 bg-[#0f0f1a]">
      <Text className="text-white">Settings</Text>
    </View>
  );
}
```

- [ ] **Step 6: Create `app/settings/[id].tsx` (stub)**

```typescript
import React from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

export default function PresetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View className="flex-1 bg-[#0f0f1a]">
      <Text className="text-white">Preset {id}</Text>
    </View>
  );
}
```

- [ ] **Step 7: Verify the app starts without errors**

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start
```

Open on simulator. Expected: dark screen showing "Home" with no red error overlay.

- [ ] **Step 8: Commit**

```bash
git add app/ src/shim.ts
git commit -m "feat: app navigation skeleton with BleProvider and i18n init"
```

---

## Task 11: Home Screen

**Files:**

- Modify: `app/index.tsx`

- [ ] **Step 1: Implement the full Home screen**

Replace `app/index.tsx`:

```typescript
import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useBle } from '../src/ble/BleContext';
import { buildPowerCommand, buildResistanceCommand } from '../src/ble/ftms';
import { loadPresets } from '../src/store/presets';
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

  const handleSelectPreset = useCallback(
    async (preset: Preset) => {
      if (connectionState !== 'connected') return;
      const command =
        preset.type === 'resistance'
          ? buildResistanceCommand(preset.value)
          : buildPowerCommand(preset.value);
      await ble.writeCommand(command);
      setActivePresetId(preset.id);
    },
    [ble, connectionState],
  );

  const statusLabel =
    connectionState === 'connected'
      ? `● ${t('home.status.connected')} · ${t('home.deviceName')}`
      : connectionState === 'scanning'
        ? t('home.status.scanning')
        : t('home.status.disconnected');

  const statusColor =
    connectionState === 'connected'
      ? '#4ade80'
      : connectionState === 'scanning'
        ? '#facc15'
        : '#ef4444';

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
          accessibilityLabel="Instellingen"
          testID="settings-button"
        >
          <Text className="text-2xl">⚙️</Text>
        </TouchableOpacity>
      </View>

      {/* Disconnected: show connect button */}
      {connectionState === 'disconnected' ? (
        <View className="flex-1 justify-center items-center">
          <TouchableOpacity
            className="bg-blue-700 py-5 px-16 rounded-2xl"
            onPress={handleConnect}
            testID="connect-button"
          >
            <Text className="text-white text-xl font-extrabold">{t('home.connectButton')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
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
                onPress={() => handleSelectPreset(preset)}
                disabled={connectionState !== 'connected'}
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

          {/* Force disconnect button — only visible in mock builds for Maestro testing */}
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
      )}
    </SafeAreaView>
  );
}
```

- [ ] **Step 2: Verify on simulator**

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start
```

Expected:

- "NIET VERBONDEN" in red, gear icon top-right
- Large "Verbinden" button centred
- Tap Verbinden → yellow "ZOEKEN..." → green "● VERBONDEN · Zwift Hub"
- 5 preset buttons fill the screen
- Tap "Normaal" → button turns blue
- Small grey "Force Disconnect (test)" button at bottom

- [ ] **Step 3: Commit**

```bash
git add app/index.tsx
git commit -m "feat: home screen with NativeWind styling and preset buttons"
```

---

## Task 12: Settings List Screen

**Files:**

- Modify: `app/settings/index.tsx`

- [ ] **Step 1: Implement Settings list screen**

Replace `app/settings/index.tsx`:

```typescript
import React, { useEffect, useState } from 'react';
import { FlatList, SafeAreaView, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { loadPresets } from '../../src/store/presets';
import { Preset } from '../../src/types';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<Preset[]>([]);

  useEffect(() => {
    loadPresets().then(setPresets);
  }, []);

  const valueLabel = (p: Preset) =>
    p.type === 'resistance'
      ? `${p.value}${t('settings.resistanceUnit')} ${t('settings.presetTypes.resistance')}`
      : `${p.value}${t('settings.wattsUnit')} ${t('settings.presetTypes.power')}`;

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <View className="flex-row items-center justify-between px-5 py-3">
        <TouchableOpacity onPress={() => router.back()} testID="back-button">
          <Text className="text-blue-400 text-base">{t('settings.back')}</Text>
        </TouchableOpacity>
        <Text className="text-slate-200 text-base font-bold">{t('settings.title')}</Text>
        <View className="w-12" />
      </View>

      <FlatList
        data={presets}
        keyExtractor={(p) => String(p.id)}
        contentContainerClassName="px-4 gap-2 pt-2"
        renderItem={({ item }) => (
          <TouchableOpacity
            className="flex-row justify-between items-center bg-[#1e2a3a] rounded-xl p-4"
            onPress={() => router.push(`/settings/${item.id}`)}
            testID={`preset-row-${item.id}`}
          >
            <View>
              <Text className="text-slate-200 text-base font-bold">{item.name}</Text>
              <Text className="text-slate-500 text-sm mt-0.5">{valueLabel(item)}</Text>
            </View>
            <Text className="text-slate-500 text-xl">›</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
```

- [ ] **Step 2: Verify on simulator**

Tap gear icon → settings list shows 5 presets. Tap "Terug" → home. Tap a row → stub detail screen.

- [ ] **Step 3: Commit**

```bash
git add app/settings/index.tsx
git commit -m "feat: settings list screen with NativeWind styling"
```

---

## Task 13: Preset Detail Screen

**Files:**

- Modify: `app/settings/[id].tsx`

- [ ] **Step 1: Implement Preset detail screen**

Replace `app/settings/[id].tsx`:

```typescript
import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Switch } from '../../components/ui/switch';
import { loadPresets, savePresets } from '../../src/store/presets';
import { Preset, PresetType } from '../../src/types';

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
    if (!preset) {
      router.back();
      return;
    }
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
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <View className="px-5 py-3">
        <TouchableOpacity onPress={handleBack} testID="detail-back-button">
          <Text className="text-blue-400 text-base">{t('settings.back')}</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-6 pt-4 gap-4">
        {/* Name */}
        <Text className="text-slate-400 text-xs font-semibold uppercase tracking-widest">
          {t('presetDetail.namePlaceholder')}
        </Text>
        <TextInput
          className="bg-[#1e2a3a] text-slate-200 text-lg font-bold rounded-xl px-4 py-3"
          value={preset.name}
          onChangeText={(name) => setPreset({ ...preset, name })}
          placeholderTextColor="#475569"
          testID="preset-name-input"
        />

        {/* Type toggle using React Native Reusables Switch */}
        <View className="flex-row items-center gap-3">
          <Text className={`text-base font-semibold ${!isResistance ? 'text-slate-500' : 'text-slate-200'}`}>
            {t('settings.presetTypes.resistance')}
          </Text>
          <Switch
            checked={!isResistance}
            onCheckedChange={(isPower) =>
              setPreset({
                ...preset,
                type: (isPower ? 'power' : 'resistance') as PresetType,
                value: isPower ? 200 : 50,
              })
            }
            testID="type-switch"
          />
          <Text className={`text-base font-semibold ${isResistance ? 'text-slate-500' : 'text-slate-200'}`}>
            {t('settings.presetTypes.power')}
          </Text>
        </View>

        {/* Value display */}
        <Text className="text-blue-400 text-5xl font-black text-center">
          {preset.value}
          {isResistance ? t('settings.resistanceUnit') : t('settings.wattsUnit')}
        </Text>

        {/* Slider */}
        <Slider
          style={{ width: '100%', height: 40 }}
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
```

- [ ] **Step 2: Verify on simulator**

Navigate settings → tap a preset → name editable, type switch works, slider adjusts value, back saves.

- [ ] **Step 3: Commit**

```bash
git add app/settings/[id].tsx
git commit -m "feat: preset detail screen with NativeWind and RN Reusables Switch"
```

---

## Task 14: RealBleService

**Files:**

- Create: `src/ble/RealBleService.ts`

- [ ] **Step 1: Create `src/ble/RealBleService.ts`**

```typescript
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

  private emit(state: ConnectionState) {
    this.listeners.forEach((cb) => cb(state));
  }

  async connect(): Promise<void> {
    const bleState = await this.manager.state();
    if (bleState !== State.PoweredOn) {
      throw new Error('Bluetooth is niet ingeschakeld.');
    }

    this.emit('scanning');

    return new Promise((resolve, reject) => {
      this.manager.startDeviceScan([FTMS_SERVICE_UUID], null, async (error, scannedDevice) => {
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
    callback(this.device ? 'connected' : 'disconnected');
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/ble/RealBleService.ts
git commit -m "feat: RealBleService using react-native-ble-plx and FTMS protocol"
```

---

## Task 15: Maestro E2E Tests

**Files:**

- Create: `.maestro/connect.yaml`
- Create: `.maestro/select-preset.yaml`
- Create: `.maestro/disconnect.yaml`
- Create: `.maestro/open-settings.yaml`
- Create: `.maestro/edit-preset.yaml`

- [ ] **Step 1: Install Maestro CLI**

```bash
curl -Ls "https://get.maestro.mobile.dev" | bash
maestro --version
```

- [ ] **Step 2: Build the Maestro test app (simulator)**

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo run:ios --simulator
```

- [ ] **Step 3: Create `.maestro/connect.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- assertVisible:
    text: 'NIET VERBONDEN'
- tapOn:
    id: 'connect-button'
- assertVisible:
    text: 'VERBONDEN'
```

- [ ] **Step 4: Create `.maestro/select-preset.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: 'connect-button'
- assertVisible:
    text: 'VERBONDEN'
- tapOn:
    id: 'preset-button-3'
- assertVisible:
    text: 'Normaal'
```

- [ ] **Step 5: Create `.maestro/disconnect.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: 'connect-button'
- assertVisible:
    text: 'VERBONDEN'
- tapOn:
    id: 'force-disconnect-button'
- assertVisible:
    text: 'NIET VERBONDEN'
```

- [ ] **Step 6: Create `.maestro/open-settings.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: 'settings-button'
- assertVisible:
    text: 'Instellingen'
- assertVisible:
    id: 'preset-row-1'
- assertVisible:
    id: 'preset-row-5'
- tapOn:
    id: 'back-button'
- assertVisible:
    text: 'NIET VERBONDEN'
```

- [ ] **Step 7: Create `.maestro/edit-preset.yaml`**

```yaml
appId: nl.diversit.zwifthubcontrol
---
- launchApp
- tapOn:
    id: 'settings-button'
- tapOn:
    id: 'preset-row-1'
- assertVisible:
    id: 'preset-name-input'
- clearText:
    id: 'preset-name-input'
- inputText:
    text: 'Super Easy'
- tapOn:
    id: 'detail-back-button'
- assertVisible:
    text: 'Super Easy'
```

- [ ] **Step 8: Run the flows**

```bash
maestro test .maestro/connect.yaml
maestro test .maestro/open-settings.yaml
maestro test .maestro/edit-preset.yaml
maestro test .maestro/select-preset.yaml
maestro test .maestro/disconnect.yaml
```

Expected: all 5 flows pass.

- [ ] **Step 9: Commit**

```bash
git add .maestro/
git commit -m "feat: Maestro e2e flows for connect, presets, settings, and edit"
```

---

## Task 16: iOS Development Build for Physical Device

**Files:** none (build configuration only)

- [ ] **Step 1: Connect iPhone via USB and trust the Mac**

On iPhone: Settings → General → VPN & Device Management → trust the developer certificate after first build.

- [ ] **Step 2: Build and install on physical device**

```bash
npx expo run:ios --device
```

Select your iPhone when prompted. Xcode 15 must be installed and the iOS SDK accepted (`sudo xcodebuild -license accept`).

- [ ] **Step 3: Verify BLE permissions prompt**

On first launch, iOS shows a Bluetooth permission dialog. Accept it.

- [ ] **Step 4: Manual BLE test with Zwift Hub**

1. Turn on Zwift Hub (pedal briefly or power on)
2. Tap "Verbinden" → status turns green with "● VERBONDEN · Zwift Hub"
3. Tap "Heel makkelijk" → trainer feels noticeably easier
4. Tap "Zwaarder" → trainer feels significantly harder
5. Tap "Normaal" → trainer returns to mid resistance

- [ ] **Step 5: Final checks**

```bash
npm test          # all 10 unit tests pass
npm run typecheck # no TypeScript errors
npm run format:check # all files formatted
```

- [ ] **Step 6: Commit**

```bash
git add .
git commit -m "chore: finalise iOS build and verify all checks pass"
```

---

## Quick Reference

| Command                                        | Purpose                       |
| ---------------------------------------------- | ----------------------------- |
| `npm test`                                     | Run all unit tests (10 total) |
| `npm run typecheck`                            | TypeScript type check         |
| `npm run format`                               | Auto-format all files         |
| `npm run format:check`                         | Check formatting (CI)         |
| `maestro test .maestro/`                       | Run all e2e flows             |
| `EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start` | Dev server with mock BLE      |
| `npx expo run:ios --device`                    | Build + install on iPhone     |
