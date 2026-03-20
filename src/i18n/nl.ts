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
