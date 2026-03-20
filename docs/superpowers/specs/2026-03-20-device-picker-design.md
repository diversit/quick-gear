# Device Picker — Design Spec

**Date:** 2026-03-20
**Feature:** BLE device discovery and selection before connecting

## Overview

Replace the current auto-connect flow (first FTMS device found wins) with a user-driven device picker: scan for compatible devices, show them in a bottom sheet, let the user choose, then connect. The chosen device is remembered for subsequent sessions.

---

## BleService Interface Changes

The existing `connect()` method (which combined scanning and connecting) is removed and replaced with three focused methods:

```ts
interface BleDevice {
  id: string    // iOS peripheral UUID
  name: string  // advertised device name
  rssi: number  // signal strength in dBm (e.g. -55)
}

// Start scanning; calls onDeviceFound for each newly discovered device.
// Returns a stopScan function.
scan(onDeviceFound: (device: BleDevice) => void): () => void

// Stop an active scan.
stopScan(): void

// Connect to a specific device by ID.
connectToDevice(deviceId: string): Promise<void>
```

`disconnect()`, `writeCommand()`, and `onConnectionStateChange()` remain unchanged.

---

## Device Storage

`src/store/device.ts` — new module, same pattern as `src/store/presets.ts`:

```ts
loadLastDeviceId(): Promise<string | null>
saveLastDeviceId(id: string): Promise<void>
```

AsyncStorage key: `lastDeviceId`.

---

## UI Flow

### Bottom sheet

A bottom sheet component rendered inside `app/index.tsx` (no new route). It is shown/hidden via local state. The sheet uses a React Native `Modal` with `animationType="slide"` and a semi-transparent backdrop, presenting from the bottom — giving native iOS bottom-sheet behaviour without adding a third-party sheet library.

### Normal startup (no remembered device)

1. Home screen shows "Verbinden" button, status: disconnected (red).
2. User taps "Verbinden" → bottom sheet slides up, scan starts immediately.
3. Sheet shows a loading spinner until the first device appears.
4. Devices appear live as they are found: each row shows name and an RSSI signal icon (1–3 bars based on signal strength: < −80 dBm = 1 bar, −80 to −60 = 2 bars, > −60 = 3 bars).
5. User taps a device → sheet closes, `connectToDevice(id)` is called, status transitions scanning → connected.
6. Device ID is saved to AsyncStorage.

### Startup with remembered device

1. App calls `loadLastDeviceId()` on mount.
2. If an ID is found, `connectToDevice(id)` is called immediately (status: scanning).
3. **Success:** status → connected. No sheet shown.
4. **Failure (10 s timeout or BLE error):** bottom sheet opens automatically with a banner: "Kon niet verbinden met [naam], zoek opnieuw." Scan starts.

### Closing the sheet without selecting

Swipe down or tap the backdrop → sheet closes, scan stops, status remains disconnected.

---

## Error Handling

| Situation | Behaviour |
|---|---|
| Bluetooth off | Alert (same as current), sheet does not open |
| Scan timeout (15 s, no devices found) | Sheet shows "Geen apparaten gevonden" + "Opnieuw scannen" button |
| Connection fails after selection | Sheet re-opens with error banner at top, scan restarts automatically |
| Device disappears mid-scan | Silently removed from list |

---

## MockBleService

`MockBleService.scan()` calls `onDeviceFound` twice after a 500 ms delay, with two fake devices:

```ts
{ id: 'mock-1', name: 'Mock Trainer 1', rssi: -55 }
{ id: 'mock-2', name: 'Mock Trainer 2', rssi: -75 }
```

`MockBleService.connectToDevice(id)` simulates a 500 ms connection delay then emits `connected`.

---

## Testing

**Unit tests:**
- `src/store/device.ts`: load/save lastDeviceId (AsyncStorage mock, same pattern as preset tests).
- `RealBleService`: not unit-tested (requires hardware); covered by manual BLE testing.

**E2E (Maestro):**
- Existing connect flow tests updated to tap a device in the picker sheet after the sheet appears.
- New flow: auto-reconnect success path (mock returns device immediately).
- New flow: auto-reconnect failure path (mock rejects, sheet opens with error banner).
