// Service / characteristic UUIDs (full 128-bit strings)
export const FTMS_SERVICE_UUID = '00001826-0000-1000-8000-00805f9b34fb';
export const CONTROL_POINT_UUID = '00002ad9-0000-1000-8000-00805f9b34fb';
export const FITNESS_MACHINE_STATUS_UUID = '00002ada-0000-1000-8000-00805f9b34fb';
export const FITNESS_MACHINE_FEATURE_UUID = '00002acc-0000-1000-8000-00805f9b34fb'; // Read: 8-byte capabilities bitmask
export const INDOOR_BIKE_DATA_UUID = '00002ad2-0000-1000-8000-00805f9b34fb'; // Notifications: live training data
export const SUPPORTED_RESISTANCE_RANGE_UUID = '00002ad6-0000-1000-8000-00805f9b34fb';

// Fitness Machine Feature (0x2ACC) bit positions
// Fitness Machine Features field (bytes 0-3): supported data types
export const FEATURE_BIT_CADENCE = 1;   // Bit 1: Instantaneous Cadence (RPM)
export const FEATURE_BIT_POWER = 14;    // Bit 14: Power Measurement (Watts)
// Target Setting Features field (bytes 4-7): remotely settable parameters
export const TARGET_BIT_POWER = 3;      // Bit 3: Targeted Power (Watt control)
export const TARGET_BIT_CADENCE = 16;   // Bit 16: Targeted Cadence
export const FITNESS_MACHINE_FEATURE_LENGTH = 8; // 2x UINT32 LE

// Control Point opcodes (sent by client)
export const OPCODE_REQUEST_CONTROL = 0x00;
export const OPCODE_RESET = 0x02;
export const OPCODE_SET_RESISTANCE = 0x04;
export const OPCODE_SET_POWER = 0x05;

// Control Point response opcode
export const RESPONSE_OPCODE = 0x80;

// Result codes (in Control Point response)
export const RESULT_SUCCESS = 0x01;
export const RESULT_NOT_SUPPORTED = 0x02;
export const RESULT_INVALID_PARAMETER = 0x03;
export const RESULT_OPERATION_FAILED = 0x04;
export const RESULT_CONTROL_NOT_PERMITTED = 0x05;

// Fitness Machine Status opcodes
export const STATUS_RESET = 0x01;
export const STATUS_STOPPED_PAUSED = 0x02;
export const STATUS_STOPPED_BY_USER = 0x03;
export const STATUS_STARTED_RESUMED = 0x04;
export const STATUS_TARGET_RESISTANCE_CHANGED = 0x07;
export const STATUS_TARGET_POWER_CHANGED = 0x08;
export const STATUS_CONTROL_PERMISSION_LOST = 0xff;

export const SUPPORTED_RESISTANCE_RANGE_LENGTH = 6; // 2x SINT16 + 1x UINT16

// CCCD: written by react-native-ble-plx internally when subscribeCharacteristic is called
// Value 0x0100 (little-endian) enables notifications per GATT spec (UUID 0x2902)
export const CCCD_ENABLE_NOTIFICATIONS = new Uint8Array([0x01, 0x00]);
