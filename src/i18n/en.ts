const en = {
  home: {
    status: {
      connected: 'CONNECTED',
      connecting: 'CONNECTING...',
      disconnected: 'NOT CONNECTED',
      scanning: 'SCANNING...',
    },
    connectButton: 'Connect',
    connectError: {
      title: 'Connection failed',
      message: 'Could not connect. Make sure Bluetooth is on and the trainer is powered on.',
    },
    devicePicker: {
      title: 'Choose a trainer',
      scanning: 'Scanning for devices…',
      noDevices: 'No devices found',
      retry: 'Scan again',
      connectError: 'Connection failed. Please try again.',
      reconnectError: 'Could not connect to {{name}}, please scan again.',
    },
    log: {
      clear: 'clear',
      empty: 'No log entries.',
    },
  },
  settings: {
    title: 'Settings',
    back: 'Back',
    resistanceUnit: '%',
    wattsUnit: 'W',
    presetTypes: {
      resistance: 'Resistance %',
      power: 'Watts',
    },
    sections: {
      buttons: 'Configure Buttons',
      other: 'Other',
      version: 'Version',
    },
    debugging: 'Debug logging',
    appVersion: 'Version {{version}} (Build: {{build}})',
  },
  presets: {
    defaults: {
      veryEasy: 'Very easy',
      easy: 'Easy',
      normal: 'Normal',
      hard: 'Hard',
      harder: 'Harder',
    },
  },
  presetDetail: {
    namePlaceholder: 'Name',
    resistanceLabel: 'Resistance',
    powerLabel: 'Power',
  },
} as const;

export default en;
