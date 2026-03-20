/**
 * Builds the FTMS Control Point byte sequence for Set Target Resistance Level (opcode 0x04).
 * @param resistancePercent - 0 to 100 (app's internal scale)
 * Wire format: uint16 little-endian in units of 0.1%, so multiply by 10.
 */
export function buildResistanceCommand(resistancePercent: number): Uint8Array {
  const wireValue = Math.round(resistancePercent * 10); // 0–1000
  return new Uint8Array([0x04, wireValue & 0xff, (wireValue >> 8) & 0xff]);
}

/**
 * Builds the FTMS Control Point byte sequence for Set Target Power (opcode 0x05).
 * @param watts - target power in watts (50–500)
 * Wire format: int16 little-endian in watts.
 */
export function buildPowerCommand(watts: number): Uint8Array {
  return new Uint8Array([0x05, watts & 0xff, (watts >> 8) & 0xff]);
}
