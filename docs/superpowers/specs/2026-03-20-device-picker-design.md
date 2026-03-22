# Device Picker — Design Spec

**Date:** 2026-03-20
**Feature:** BLE device discovery and selection before connecting

## Overview

Replace the current auto-connect flow (first FTMS device found wins) with a user-driven device picker: scan for compatible devices, show them in a bottom sheet, let the user choose, then connect. The chosen device is remembered for subsequent sessions.

---

## Type Changes (`src/types.ts`)

### New type: `BleDevice`

```ts
export interface BleDevice {
  id: string; // iOS peripheral UUID
  name: string; // advertised device name; falls back to the peripheral ID if no name is advertised
  rssi: number; // signal strength in dBm (e.g. -55)
}
```

`name` is always a non-null string. `RealBleService` substitutes the peripheral `id` when the BLE advertisement contains no name.

### Updated type: `ConnectionState`

```ts
export type ConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'connected';
```

| Value            | Meaning                                                     |
| ---------------- | ----------------------------------------------------------- |
| `'disconnected'` | Idle, no active scan or connection                          |
| `'scanning'`     | Actively scanning for nearby devices (picker sheet is open) |
| `'connecting'`   | Connecting to a specific known device                       |
| `'connected'`    | Connected and ready                                         |

---

## BleService Interface Changes (`src/ble/BleService.ts`)

The existing `connect()` method is removed and replaced with two focused methods.

```ts
/**
 * Start scanning for FTMS devices.
 * - Performs the Bluetooth power/permission check before starting; throws 'BLUETOOTH_OFF' if BT is not ready.
 * - Emits 'scanning' connection state immediately before scanning begins.
 * - Calls onDeviceFound each time a new device is discovered (may be called multiple times).
 * - If scan() is called while already scanning, it is a no-op.
 * - The Promise resolves immediately after the scan has started (before any onDeviceFound calls),
 *   making the stop function available for early cancellation.
 * - Returns a stopScan function. Calling it stops the scan and emits 'disconnected'.
 */
scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void>

/**
 * Connect to a specific device by its ID.
 * - Automatically stops any active scan internally (without emitting 'disconnected').
 * - Emits 'connecting' immediately on call.
 * - Emits 'connected' on success, 'disconnected' on failure.
 * - Rejects the returned Promise on connection failure.
 */
connectToDevice(deviceId: string): Promise<void>
```

`disconnect()`, `writeCommand()`, and `onConnectionStateChange()` remain unchanged.

**Stop function vs `connectToDevice` — which to use when:**

- When the user **selects a device**: call `connectToDevice(id)` directly. Do NOT call the stop function first. `connectToDevice()` stops the scan internally without emitting `'disconnected'`, avoiding a state flash.
- When the user **dismisses the sheet without selecting**: call the stop function. This stops the scan and emits `'disconnected'`.

---

## BleContext (`src/ble/BleContext.tsx`)

`BleContext` exposes the full `BleService` interface via `useBle()`. The new `scan()` and `connectToDevice()` methods are automatically available to consumers once added to the interface. The existing `connect()` call in any setup code is removed.

---

## Device Storage (`src/store/device.ts`)

New module, same pattern as `src/store/presets.ts`. Stores both ID and name so the failure banner can display the device name without an active scan.

```ts
export interface StoredDevice {
  id: string;
  name: string;
}

export function loadLastDevice(): Promise<StoredDevice | null>;
export function saveLastDevice(device: StoredDevice): Promise<void>;
```

AsyncStorage key: `lastDevice` (JSON-serialised `StoredDevice`). Returns `null` if nothing is stored or if stored data is malformed.

---

## UI Flow

### Bottom sheet

A bottom sheet rendered inside `app/index.tsx` (no new route). Implemented as a React Native `Modal` with `animationType="slide"`, `transparent={true}`, and a semi-transparent dark backdrop (`rgba(0,0,0,0.6)`). The modal covers the full screen; the sheet content occupies the bottom portion. Behind the backdrop, the home screen (including the connect button) remains rendered but is not interactive.

`testID="device-picker-sheet"` on the sheet container.

### Home screen layout per connection state

| State            | Connect button         | Preset grid                      |
| ---------------- | ---------------------- | -------------------------------- |
| `'disconnected'` | Visible and enabled    | Hidden                           |
| `'scanning'`     | Hidden (sheet is open) | Hidden                           |
| `'connecting'`   | Hidden                 | Visible but all buttons disabled |
| `'connected'`    | Hidden                 | Visible and enabled              |

While `'connecting'`, the preset grid is shown so the layout does not shift when the connection completes, but buttons are disabled because no device is ready yet.

### Auto-connect on mount

In `app/index.tsx`, a `useEffect` with an empty dependency array runs on mount:

1. Calls `loadLastDevice()`.
2. If a stored device exists, calls `connectToDevice(id)` immediately.
3. Connection state → `'connecting'`; on success → `'connected'`; on failure → `'disconnected'`, then the picker sheet opens automatically (see "Startup with remembered device" below).

### Normal startup (no remembered device)

1. Home screen shows "Verbinden" button (`testID="connect-button"`), status: disconnected (red).
2. User taps "Verbinden" → `scan()` is called. Connection state → `'scanning'`. Bottom sheet opens.
3. Sheet shows a loading spinner (`testID="scanner-loading"`) until the first device appears.
4. Devices appear live as they are found. Each row (`testID="device-row-{id}"`) shows:
   - Device name (bold)
   - RSSI signal bars: 1 bar if RSSI < −80 dBm, 2 bars if −80 to −60, 3 bars if > −60.
5. User taps a device → `connectToDevice(id)` is called (scan stops internally). Sheet closes. State → `'connecting'`, then `'connected'`. Device saved via `saveLastDevice({ id, name })`.
6. On `connectToDevice()` rejection: sheet re-opens, error banner shown (`testID="connect-error-banner"`), `scan()` called again. State → `'scanning'`.

### Startup with remembered device

1. On mount, `connectToDevice(storedDevice.id)` is called automatically. State → `'connecting'`.
2. **Success:** state → `'connected'`. No sheet shown.
3. **Failure (10 s timeout or BLE error):** bottom sheet opens with a banner: `"Kon niet verbinden met [naam], zoek opnieuw."` (`testID="reconnect-error-banner"`). `scan()` called. State → `'scanning'`.

**Timeout values:**

- Auto-reconnect (`connectToDevice` to a known device): **10 s** — device is known; if unreachable in 10 s it is likely out of range.
- Scan timeout (no devices found during normal scan): **15 s** — discovery takes longer as the app waits for advertisements.

### Closing the sheet without selecting

Tap the backdrop (`testID="device-picker-backdrop"`) → the stop function is called → scan stops, state → `'disconnected'`, sheet closes. Swipe-down gesture on the modal is disabled; only the backdrop tap dismisses the sheet.

### Scan timeout during normal flow

If 15 s pass with no devices found, the spinner is replaced with "Geen apparaten gevonden" and an "Opnieuw scannen" button (`testID="retry-scan-button"`). Tapping it calls `scan()` again.

---

## Error Handling

| Situation                             | Behaviour                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Bluetooth off (detected in `scan()`)  | Alert, sheet does not open, state stays `'disconnected'`                                                 |
| Scan timeout (15 s, no devices found) | Sheet shows "Geen apparaten gevonden" + "Opnieuw scannen" button                                         |
| Connection fails after selection      | Sheet re-opens, error banner shown, `scan()` called again                                                |
| Auto-reconnect failure (10 s)         | Sheet opens, reconnect error banner shown, `scan()` called                                               |
| Device disappears mid-scan            | Not removed from list (react-native-ble-plx has no lost-device callback; deferred to future enhancement) |

`connectToDevice()` rejection is caught by the caller (`app/index.tsx`), which re-opens the sheet and calls `scan()`.

---

## i18n — New Keys for `src/i18n/nl.ts`

```ts
'home.status.connecting': 'Verbinden…',
'home.devicePicker.title': 'Kies een trainer',
'home.devicePicker.scanning': 'Zoeken naar apparaten…',
'home.devicePicker.noDevices': 'Geen apparaten gevonden',
'home.devicePicker.retry': 'Opnieuw scannen',
'home.devicePicker.connectError': 'Verbinding mislukt. Kies opnieuw.',
'home.devicePicker.reconnectError': 'Kon niet verbinden met {{name}}, zoek opnieuw.',
```

The `'connecting'` connection state maps to `'home.status.connecting'` in the status label logic (yellow, same colour as `'scanning'`).

The existing `'home.status.connected'` label currently shows `'home.deviceName'` (hardcoded `'Zwift Hub'`). After this feature, the connected status label uses the `name` from the saved `StoredDevice` instead. The `home.deviceName` i18n key is removed.

**`scan()` failure (Bluetooth off):** the rejection is caught in the `handleConnect` function in `app/index.tsx` and shows an Alert reusing the existing `home.connectError.title` / `home.connectError.message` keys. No new i18n keys are needed for this case.

---

## MockBleService (`src/ble/MockBleService.ts`)

### `scan(onDeviceFound)`

Emits `'scanning'` immediately. If `EXPO_PUBLIC_MOCK_NO_DEVICES=true`, schedules no `onDeviceFound` calls (simulates no nearby devices for the scan-timeout E2E test). Otherwise schedules two calls:

- **t = 500 ms:** emit `{ id: 'mock-1', name: 'Mock Trainer 1', rssi: -55 }`
- **t = 800 ms:** emit `{ id: 'mock-2', name: 'Mock Trainer 2', rssi: -75 }`

Returns a stop function that cancels any pending timeouts and emits `'disconnected'` (regardless of whether `EXPO_PUBLIC_MOCK_NO_DEVICES` is set).

If called while already scanning (re-entrant), it is a no-op (consistent with the interface contract).

### `connectToDevice(id)`

Emits `'connecting'` immediately (synchronously). Then:

- **If `simulateConnectFailure` is false (default):** waits 500 ms, emits `'connected'`, resolves.
- **If `simulateConnectFailure` is true:** waits 500 ms, emits `'disconnected'`, rejects with `new Error('CONNECT_FAILED')`.

### `simulateConnectFailure(shouldFail: boolean)`

Configures whether the next `connectToDevice()` call should fail. Initialised from the env var `EXPO_PUBLIC_MOCK_CONNECT_FAIL` at instantiation time: if `"true"`, defaults to `true`.

This allows Maestro E2E tests to trigger failure via a launch argument without needing to call TypeScript methods at runtime.

### `simulateConnectionState()`

Retained unchanged for existing Maestro tests.

---

## Testing

### Unit tests

- `src/store/device.ts`: `loadLastDevice()` returns `null` when nothing is stored; returns the stored value after `saveLastDevice()`; returns `null` gracefully when stored data is malformed JSON. AsyncStorage mock, same pattern as preset tests.

### E2E (Maestro)

Required `testID` values:

- `device-picker-sheet` — the bottom sheet modal
- `device-picker-backdrop` — backdrop tap target
- `scanner-loading` — loading spinner
- `device-row-{id}` — each device row (e.g. `device-row-mock-1`)
- `connect-error-banner` — error banner after selection failure
- `reconnect-error-banner` — error banner after auto-reconnect failure
- `retry-scan-button` — "Opnieuw scannen" button

**Updated flows:**

- Existing connect flow: tap "Verbinden" → wait for `device-picker-sheet` → tap `device-row-mock-1` → assert connected state.

**New flows:**

- Auto-reconnect success: pre-seed AsyncStorage with `lastDevice = { id: "mock-1", name: "Mock Trainer 1" }` before launch → assert connected state without sheet appearing.
- Auto-reconnect failure: pre-seed `lastDevice` + launch with `EXPO_PUBLIC_MOCK_CONNECT_FAIL=true` → assert `reconnect-error-banner` visible → assert `device-picker-sheet` visible.
- Scan timeout: configure mock to never call `onDeviceFound` (a separate env var `EXPO_PUBLIC_MOCK_NO_DEVICES=true` makes `scan()` emit no devices) → wait for `retry-scan-button` → assert visible.
- Sheet dismissed: open sheet → tap `device-picker-backdrop` → assert sheet gone, assert state disconnected.
