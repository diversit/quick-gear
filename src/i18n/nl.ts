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
      message: 'Kan geen verbinding maken. Controleer of Bluetooth aanstaat en de trainer aan is.',
    },
    devicePicker: {
      title: 'Kies een trainer',
      scanning: 'Zoeken naar apparaten…',
      noDevices: 'Geen apparaten gevonden',
      retry: 'Opnieuw scannen',
      connectError: 'Verbinding mislukt. Kies opnieuw.',
      reconnectError: 'Kon niet verbinden met {{name}}, zoek opnieuw.',
    },
    log: {
      clear: 'wis',
      empty: 'Geen log entries.',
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
    sections: {
      buttons: 'Configureer Buttons',
      other: 'Overig',
      version: 'Versie',
    },
    debugging: 'Debug logging',
    appVersion: 'Versie {{version}} (Build: {{build}})',
  },
  presets: {
    defaults: {
      veryEasy: 'Heel makkelijk',
      easy: 'Makkelijk',
      normal: 'Normaal',
      hard: 'Zwaar',
      harder: 'Zwaarder',
    },
  },
  presetDetail: {
    namePlaceholder: 'Naam',
    resistanceLabel: 'Weerstand',
    powerLabel: 'Vermogen',
  },
} as const;

export default nl;
