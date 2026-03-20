const nl = {
  home: {
    status: {
      connected: 'VERBONDEN',
      disconnected: 'NIET VERBONDEN',
      scanning: 'ZOEKEN...',
    },
    connectButton: 'Verbinden',
    deviceName: 'Zwift Hub',
    connectError: {
      title: 'Verbinding mislukt',
      message:
        'Kan geen verbinding maken met de Zwift Hub. Controleer of Bluetooth aanstaat en de trainer aan is.',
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
