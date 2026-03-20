# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

You are working inside /Users/joostdenboer/Projects/diversit/zwifthub-control ONLY.

- Freely read/write/delete anything inside this directory
- Run any Maven/Quarkus/git/node/npx command scoped to this project
- NEVER touch anything outside this directory
- NEVER run destructive system commands (rm -rf /, dd, shutdown, etc.)

## Project

**ZwiftHub Control** — A standalone iPhone app (Expo/TypeScript) that controls the Zwift Hub indoor trainer resistance via BLE (Bluetooth FTMS protocol), so the user can run Apple Fitness+ without needing a cycling app.

Design spec: `docs/superpowers/specs/2026-03-20-zwifthub-control-design.md`
Implementation plan: `docs/superpowers/plans/2026-03-20-zwifthub-control.md`

## Commands

```bash
npm test                   # Run all unit tests (Jest)
npm run typecheck          # TypeScript type check (tsc --noEmit)
npm run format             # Auto-format all files (Prettier)
npm run format:check       # Check formatting (CI)

EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start   # Dev server with mock BLE (no physical trainer needed)
npx expo run:ios --device                       # Build + install on physical iPhone

maestro test .maestro/     # Run all Maestro e2e flows (requires simulator build)
```

Run a single test file:

```bash
npm test -- __tests__/ble/ftms.test.ts
```

## Architecture

### BLE Layer

The BLE layer sits behind a `BleService` TypeScript interface (`src/ble/BleService.ts`). Two implementations exist:

- **`RealBleService`** — uses `react-native-ble-plx` to scan for and connect to FTMS devices (`0x1826`), writes commands to the Control Point characteristic (`0x2AD9`)
- **`MockBleService`** — in-memory mock with `simulateConnectionState()` for Maestro e2e tests and local dev

`BleContext.tsx` provides a `BleProvider` component and `useBle()` hook. `createBleService()` selects the implementation based on `EXPO_PUBLIC_USE_MOCK_BLE` env var — the real service is lazy-required to avoid crashing in simulator builds.

### FTMS Protocol

`src/ble/ftms.ts` contains pure functions for encoding BLE commands:

- `buildResistanceCommand(percent)` → opcode `0x04` + uint16 little-endian (app value × 10, so 0–100% maps to 0–1000 wire units)
- `buildPowerCommand(watts)` → opcode `0x05` + int16 little-endian

### Screens (expo-router file-based)

```
app/
  _layout.tsx         # Root: BleProvider + i18n init + Stack navigator
  index.tsx           # Home: connection status header, connect button, 5 preset buttons
  settings/
    _layout.tsx       # Settings stack
    index.tsx         # Preset list (5 rows with chevrons)
    [id].tsx          # Preset detail: name input, type toggle (Switch), value slider — saves on back
```

### Preset Storage

`src/store/presets.ts` loads/saves a `Preset[]` to AsyncStorage under key `presets`. On first run, returns 5 default presets from `src/store/defaults.ts` (Dutch names, resistance type, 20–80% range).

### Styling

Uses **NativeWind v4** (not standard Tailwind CSS — that's web-only). Classes applied via `className` prop on React Native components. UI primitives (Switch) from **React Native Reusables** (not Radix UI — that's web-only). `lib/utils.ts` exports `cn()` using `clsx` + `tailwind-merge`.

### i18n

All UI strings go through `i18next` + `react-i18next`. Dutch translations in `src/i18n/nl.ts`. Components use `const { t } = useTranslation()`. Preset names are user-defined and are NOT translated.

### Testing

- **Unit tests** (Jest + `@testing-library/react-native`): FTMS byte encoding logic + AsyncStorage preset load/save. AsyncStorage is auto-mocked by `jest-expo`.
- **E2E tests** (Maestro): `.maestro/` YAML flows run against a simulator build with `EXPO_PUBLIC_USE_MOCK_BLE=true`.

### Buffer Polyfill

`src/shim.ts` sets `global.Buffer = Buffer` (from the `buffer` npm package). This is imported first in `app/_layout.tsx` because `react-native-ble-plx` needs it for base64 command encoding.

## Key Constraints

- iOS only (no Android)
- Expo managed workflow — no native Swift/Kotlin code
- Full 128-bit UUIDs required by `react-native-ble-plx`: `00001826-0000-1000-8000-00805f9b34fb` (service), `00002ad9-0000-1000-8000-00805f9b34fb` (control point)
- BLE hardware testing is manual only — no simulator can connect to a physical Zwift Hub
