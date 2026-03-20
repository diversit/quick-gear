# ZwiftHub Control — Design Spec

**Date:** 2026-03-20
**Status:** Approved

## Problem

The Zwift Hub indoor trainer cannot be controlled by Apple Fitness+. The only workaround — running MyWoosh on iPhone alongside Fitness+ — is painful: small UI, tiny buttons, only +1/-1 resistance steps, and virtual course grade still affects resistance.

**Goal:** A standalone iPhone app that directly controls Zwift Hub resistance via BLE, so the user can run Fitness+ (on iPad/TV/Apple Watch) without needing any cycling app.

---

## Tech Stack

| Component | Choice | Reason |
|---|---|---|
| Framework | Expo (managed workflow) | TypeScript-first, React-based, no Swift required |
| Language | TypeScript | Matches user's backend skills |
| BLE | `react-native-ble-plx` | Mature library, FTMS support, iOS CoreBluetooth wrapper |
| Navigation | `expo-router` | File-based routing, simple for 3 screens |
| Persistence | `@react-native-async-storage/async-storage` | Preset config stored locally on device |
| Build | Xcode 15 (local, Ventura compatible) | Required for iOS development build |

> **Note:** Electron was explicitly ruled out — it targets desktop (macOS/Windows/Linux) and has no access to iOS BLE APIs.

---

## BLE Protocol

The Zwift Hub implements **FTMS (Fitness Machine Service)**, a standard BLE GATT profile used by all modern smart trainers.

| Item | Value |
|---|---|
| Service UUID | `0x1826` |
| Control Point characteristic | `0x2AD9` (write + indicate) |
| Status characteristic | `0x2ADA` (notify) |

### Commands used

| Opcode | Command | Description |
|---|---|---|
| `0x04` | Set Target Resistance Level | 0–100% in units of 0.1% (wire value 0–1000). The app stores resistance as 0–100 and multiplies by 10 before writing to the characteristic. |
| `0x05` | Set Target Power | Target watts (range: 50–500W). Optional per-preset alternative. |

Both commands bypass virtual course simulation entirely (no grade effect from a virtual parcour), which is the core requirement.

### Connection model

- The app exclusively holds the BLE connection to the Zwift Hub.
- No other app can connect simultaneously — this is the intended behaviour.
- On connect: scan for devices advertising FTMS service (`0x1826`), auto-connect to Zwift Hub.

---

## Screens

### Screen 1 — Main (Home)

The primary screen during a workout.

**Layout:**
- Header bar: connection status indicator (● VERBONDEN · Zwift Hub) left, settings gear icon right
- When disconnected: large "Verbinden" button in place of presets. Tapping initiates a fresh BLE scan for devices advertising FTMS service (`0x1826`) and auto-connects to the first Zwift Hub found.
- 5 full-width preset buttons, stacked vertically, filling available screen height
- Each button: preset name centered (large, bold) + configured value below (e.g. "50%")
- Active preset: blue filled background, others dark with subtle border

**Behaviour:**
- Tapping a preset writes the FTMS Control Point command immediately
- Active preset state is updated optimistically (no round-trip confirmation needed)
- Connection loss: show disconnected state, buttons disabled

### Screen 2 — Settings (Preset List)

Accessible via gear icon on main screen.

**Layout:**
- Back button top-left
- List of 5 preset rows, each showing name + current value
- Chevron on right → navigates to detail screen

### Screen 3 — Preset Detail

Edit a single preset.

**Layout:**
- Back button top-left
- Text input: preset name
- Segmented control: "Weerstand %" / "Watts"
- Slider + numeric display for value
  - Resistance %: range 0–100, step 1
  - Watts: range 50–500, step 5
- Changes saved automatically on navigate-back (no explicit save button)

---

## Default Preset Values

| # | Name | Type | Value |
|---|---|---|---|
| 1 | Heel makkelijk | Resistance % | 20% |
| 2 | Makkelijk | Resistance % | 35% |
| 3 | Normaal | Resistance % | 50% |
| 4 | Zwaar | Resistance % | 65% |
| 5 | Zwaarder | Resistance % | 80% |

---

## Data Model

```typescript
type PresetType = 'resistance' | 'power';

interface Preset {
  id: number;         // 1–5
  name: string;
  type: PresetType;
  value: number;      // 0–100 for resistance (multiplied by 10 when writing FTMS command), 50–500 for power (watts)
}
```

Stored as JSON in AsyncStorage under key `presets`.

---

## Out of Scope (v1)

- Live data display (cadence, power output) — future enhancement
- Interval timer / structured workouts
- Multiple trainer support
- Cloud sync or sharing of presets
- Android support (iOS only)
