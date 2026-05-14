import {
  OPCODE_REQUEST_CONTROL,
  OPCODE_SET_RESISTANCE,
  OPCODE_SET_POWER,
  RESPONSE_OPCODE,
} from './constants';

/**
 * Builds the FTMS Control Point byte sequence for Request Control (opcode 0x00).
 */
export function buildRequestControlCommand(): Uint8Array {
  return new Uint8Array([OPCODE_REQUEST_CONTROL]);
}

/**
 * Builds the FTMS Control Point byte sequence for Set Target Resistance Level (opcode 0x04).
 * @param resistancePercent - 0 to 100 (app's internal scale)
 * Wire format: uint16 little-endian in units of 0.1%, so multiply by 10.
 */
export function buildResistanceCommand(resistancePercent: number): Uint8Array {
  const wireValue = Math.round(resistancePercent * 10); // 0–1000
  return new Uint8Array([OPCODE_SET_RESISTANCE, wireValue & 0xff, (wireValue >> 8) & 0xff]);
}

/**
 * Builds the FTMS Control Point byte sequence for Set Target Power (opcode 0x05).
 * @param watts - target power in watts (50–500)
 * Wire format: int16 little-endian in watts.
 */
export function buildPowerCommand(watts: number): Uint8Array {
  return new Uint8Array([OPCODE_SET_POWER, watts & 0xff, (watts >> 8) & 0xff]);
}

/**
 * Parses an Indoor Bike Data (0x2AD2) notification payload.
 * Returns instantaneous cadence (RPM) and power (watts), or null if not present in this packet.
 *
 * Flags field (uint16 LE) bit map (FTMS spec):
 *   bit 0: More Data — when 0, Instantaneous Speed (2 bytes) is present
 *   bit 1: Average Speed (2 bytes)
 *   bit 2: Instantaneous Cadence (2 bytes, 0.5 rpm/unit)
 *   bit 3: Average Cadence (2 bytes)
 *   bit 4: Total Distance (3 bytes)
 *   bit 5: Resistance Level (2 bytes)
 *   bit 6: Instantaneous Power (2 bytes, sint16 watts)
 */
export function parseIndoorBikeData(data: Uint8Array): {
  rpm: number | null;
  watts: number | null;
} {
  if (data.length < 2) return { rpm: null, watts: null };

  const flags = data[0] | (data[1] << 8);
  let offset = 2;

  // Bit 0 = 0 → Instantaneous Speed present (2 bytes)
  if ((flags & 0x0001) === 0) offset += 2;
  // Bit 1 → Average Speed (2 bytes)
  if (flags & 0x0002) offset += 2;

  let rpm: number | null = null;
  // Bit 2 → Instantaneous Cadence (uint16, 0.5 rpm per unit)
  if (flags & 0x0004) {
    if (offset + 1 < data.length) {
      rpm = (data[offset] | (data[offset + 1] << 8)) * 0.5;
    }
    offset += 2;
  }

  // Bit 3 → Average Cadence (2 bytes)
  if (flags & 0x0008) offset += 2;
  // Bit 4 → Total Distance (3 bytes)
  if (flags & 0x0010) offset += 3;
  // Bit 5 → Resistance Level (2 bytes)
  if (flags & 0x0020) offset += 2;

  let watts: number | null = null;
  // Bit 6 → Instantaneous Power (sint16)
  if (flags & 0x0040) {
    if (offset + 1 < data.length) {
      const raw = data[offset] | (data[offset + 1] << 8);
      watts = raw > 0x7fff ? raw - 0x10000 : raw;
    }
  }

  return { rpm, watts };
}

/**
 * Parses a Control Point response indication.
 * Returns null if data is not a valid response (length < 3 or first byte !== RESPONSE_OPCODE).
 */
export function parseControlPointResponse(
  data: Uint8Array,
): { requestOpcode: number; resultCode: number } | null {
  if (data.length < 3 || data[0] !== RESPONSE_OPCODE) return null;
  return { requestOpcode: data[1], resultCode: data[2] };
}
