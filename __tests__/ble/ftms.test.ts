import { buildResistanceCommand, buildPowerCommand } from '../../src/ftms/commands';

describe('buildResistanceCommand', () => {
  it('encodes 0% as wire value 0', () => {
    const cmd = buildResistanceCommand(0);
    expect(cmd[0]).toBe(0x04); // opcode
    expect(cmd[1]).toBe(0x00); // low byte of 0
    expect(cmd[2]).toBe(0x00); // high byte of 0
  });

  it('encodes 50% as wire value 500 (0x01F4)', () => {
    const cmd = buildResistanceCommand(50);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xf4); // 500 & 0xff
    expect(cmd[2]).toBe(0x01); // 500 >> 8
  });

  it('encodes 100% as wire value 1000 (0x03E8)', () => {
    const cmd = buildResistanceCommand(100);
    expect(cmd[0]).toBe(0x04);
    expect(cmd[1]).toBe(0xe8); // 1000 & 0xff
    expect(cmd[2]).toBe(0x03); // 1000 >> 8
  });

  it('returns a 3-byte Uint8Array', () => {
    expect(buildResistanceCommand(50)).toHaveLength(3);
  });
});

describe('buildPowerCommand', () => {
  it('encodes 200W correctly', () => {
    const cmd = buildPowerCommand(200);
    expect(cmd[0]).toBe(0x05); // opcode
    expect(cmd[1]).toBe(0xc8); // 200 & 0xff
    expect(cmd[2]).toBe(0x00); // 200 >> 8
  });

  it('encodes 500W correctly', () => {
    const cmd = buildPowerCommand(500);
    expect(cmd[0]).toBe(0x05);
    expect(cmd[1]).toBe(0xf4); // 500 & 0xff
    expect(cmd[2]).toBe(0x01); // 500 >> 8
  });

  it('returns a 3-byte Uint8Array', () => {
    expect(buildPowerCommand(200)).toHaveLength(3);
  });
});
