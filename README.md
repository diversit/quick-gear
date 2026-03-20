# ZwiftHub Control

Een standalone iPhone-app die de weerstand van de Zwift Hub indoor trainer bestuurt via Bluetooth (FTMS-protocol). Hiermee kun je Apple Fitness+ gebruiken zonder een aparte cycling-app.

## Vereisten

- macOS met [Xcode](https://developer.apple.com/xcode/) geïnstalleerd
- Node.js 18+
- CocoaPods (voor de iOS native build)

## Installatie

```bash
# 1. Installeer CocoaPods (eenmalig)
brew install cocoapods

# 2. Installeer Node-dependencies
npm install
```

## App op iPhone zetten

Verbind je iPhone via USB met je Mac en vertrouw de computer als daarom gevraagd wordt. Voer dan uit:

```bash
npx expo run:ios --device
```

De eerste keer duurt dit ~5 minuten. Daarna gaat het sneller. De app wordt automatisch geïnstalleerd en gestart op je iPhone.

> De app heeft toestemming nodig voor Bluetooth. Geef die de eerste keer dat de app erom vraagt.

## Ontwikkelen zonder fysieke trainer

Start een dev-server met een gesimuleerde BLE-verbinding:

```bash
EXPO_PUBLIC_USE_MOCK_BLE=true npx expo start
```

Open de app vervolgens via de Expo Go-app of een simulator. Er verschijnen twee nep-apparaten in de picker zodat je de UI kunt testen.

## Commando's

```bash
npm test               # Unit tests (Jest)
npm run typecheck      # TypeScript type check
npm run format         # Automatisch formatteren (Prettier)
npm run format:check   # Formattering controleren (CI)

maestro test .maestro/ # E2E-tests (vereist simulator build met mock BLE)
```

## Architectuur

- **BLE-laag** — `src/ble/BleService.ts` definieert de interface. `RealBleService` gebruikt `react-native-ble-plx`; `MockBleService` is een in-memory mock voor tests.
- **Schermen** — expo-router met bestandsgebaseerde routing (`app/`)
- **Presets** — 5 instelbare weerstand- of vermogenswaarden, opgeslagen in AsyncStorage
- **Vertalingen** — Nederlands via `i18next` (`src/i18n/nl.ts`)
- **Styling** — NativeWind v4 (Tailwind CSS voor React Native)
