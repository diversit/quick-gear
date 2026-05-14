# Quick Gear

A standalone iPhone app that controls the resistance of an indoor smart trainer via Bluetooth (FTMS protocol), so you can use Apple Fitness+ without a separate cycling app.

Currently tested and compatible with these devices:

- Zwift Hub

Compatible with:

- iPhone 6s or later, running **iOS 15.1 or higher**

> Android Support:
>
> I have no Android devices to test this app on. If anyone can test this app on Android and provide feedback, via an 'Issue' on this project, I am more than happy to apply any fixes and publish the app when no issues exist.

## Features

- **5 preset buttons** — one tap sets the trainer to a predefined resistance level or wattage target.
- **Resistance or power control** — each preset can be configured as either a resistance percentage (0–100%) or a wattage target (watts), depending on your preference.
- **Live RPM and Watts display** — instantaneous cadence and power are shown above the preset buttons, but only if the connected trainer reports support for those metrics.
- **Device memory** — the app remembers the last connected trainer and reconnects automatically on the next launch.

## Development

### Requirements

- macOS with [Xcode](https://developer.apple.com/xcode/) installed
- Node.js 18+
- CocoaPods (for the iOS native build)

### Setup

```bash
# 1. Install CocoaPods (once)
brew install cocoapods

# 2. Install Node dependencies
npm install
```

### Running on iPhone

Connect your iPhone via USB, trust the computer when prompted, then run:

```bash
npx expo run:ios --device [--no-build-cache]
```

The first build takes ~5 minutes. The app is automatically installed and launched on your iPhone.

> The app requires Bluetooth permission. Grant it when prompted on first launch.

> When need to clean the ios build, run `npx expo prebuild --platform ios --clean`.

### Stale simulator install (worktrees)

When working in a git worktree, the iOS simulator may keep launching a previously installed version of the app (from a different branch) instead of the new build. Both builds share the same bundle ID, so Expo doesn't always force-reinstall.

Fix: uninstall the old app first, then rebuild:

```bash
npm run ios:fresh
# equivalent to: xcrun simctl uninstall booted eu.diversit.quickgear && npx expo run:ios
```

### Development without a physical trainer

Start a dev server with a simulated BLE connection:

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start
```

Open the app via Expo Go or a simulator. Two fake devices appear in the picker so you can test the UI without a trainer.

### Commands

```bash
npm test               # Unit tests (Jest)
npm run typecheck      # TypeScript type check
npm run format         # Auto-format with Prettier
npm run format:check   # Check formatting (CI)

maestro test .maestro/ # E2E tests (requires simulator build with mock BLE)
```

## Workflows

When creating a pull request, a Github workflow is started to run all tests.

To deploy the app, 2 EAS workflows exist.

- testflight : run when PR is merged with main OR when the PR is labeled with `testflight`.
- appstore : run when a release is made in Github where the release name **must** start with a 'v'.

Setup and run build with EAS CLI first to gather credentials and link the project to EAS.

```bash
npx eas-cli@latest build --platform ios
```

Run a workflow from cli

```bash
npx eas-cli@latest workflow:run testflight.yaml
```

### Architecture

- **BLE layer** — `src/ble/BleService.ts` defines the interface. `RealBleService` uses `react-native-ble-plx`; `MockBleService` is an in-memory mock for tests.
- **Screens** — expo-router with file-based routing (`app/`). All files inside `app/` are automatically treated as routes — this is why screens live there and not in `src/`. Moving them would break navigation.
- **Presets** — 5 configurable resistance or power targets, stored in AsyncStorage
- **i18n** — Dutch translations via `i18next` (`src/i18n/nl.ts`)
- **Styling** — NativeWind v4 (Tailwind CSS for React Native)

#### Folder structure

| Folder        | Purpose                                                                           |
| ------------- | --------------------------------------------------------------------------------- |
| `app/`        | Screens (routes). Governed by expo-router — do not move screen files out of here. |
| `src/`        | Reusable logic: BLE layer, FTMS protocol, stores, types, i18n.                    |
| `components/` | Reusable UI components shared across screens.                                     |
