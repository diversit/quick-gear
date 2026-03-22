import {
  OPCODE_REQUEST_CONTROL,
  OPCODE_RESET,
  OPCODE_SET_RESISTANCE,
  OPCODE_SET_POWER,
  RESPONSE_OPCODE,
  RESULT_SUCCESS,
  RESULT_NOT_SUPPORTED,
  RESULT_INVALID_PARAMETER,
  RESULT_OPERATION_FAILED,
  RESULT_CONTROL_NOT_PERMITTED,
  STATUS_RESET,
  STATUS_STOPPED_PAUSED,
  STATUS_STOPPED_BY_USER,
  STATUS_STARTED_RESUMED,
  STATUS_TARGET_RESISTANCE_CHANGED,
  STATUS_TARGET_POWER_CHANGED,
  STATUS_CONTROL_PERMISSION_LOST,
} from './constants';

/**
 * Returns a human-readable Dutch description of an FTMS Control Point command.
 */
export function describeCommand(command: Uint8Array): string {
  if (command.length === 0) return 'Leeg commando';
  switch (command[0]) {
    case OPCODE_REQUEST_CONTROL:
      return 'Request Control';
    case OPCODE_RESET:
      return 'Reset';
    case OPCODE_SET_RESISTANCE: {
      if (command.length >= 3) {
        const percent = (command[1] | (command[2] << 8)) / 10;
        return `Set Resistance ${percent}%`;
      }
      return 'Set Resistance (ongeldig)';
    }
    case OPCODE_SET_POWER: {
      if (command.length >= 3) {
        const raw = command[1] | (command[2] << 8);
        const watts = raw > 0x7fff ? raw - 0x10000 : raw;
        return `Set Power ${watts}W`;
      }
      return 'Set Power (ongeldig)';
    }
    default:
      return `Onbekend opcode 0x${command[0].toString(16).padStart(2, '0')}`;
  }
}

const RESULT_NAMES: Record<number, string> = {
  [RESULT_SUCCESS]: 'OK',
  [RESULT_NOT_SUPPORTED]: 'Niet ondersteund',
  [RESULT_INVALID_PARAMETER]: 'Ongeldige parameter',
  [RESULT_OPERATION_FAILED]: 'Mislukt',
  [RESULT_CONTROL_NOT_PERMITTED]: 'Control niet toegestaan',
};

const REQUEST_NAMES: Record<number, string> = {
  [OPCODE_REQUEST_CONTROL]: 'Request Control',
  [OPCODE_RESET]: 'Reset',
  [OPCODE_SET_RESISTANCE]: 'Set Resistance',
  [OPCODE_SET_POWER]: 'Set Power',
};

/**
 * Returns a human-readable Dutch description of an FTMS Control Point response indication.
 */
export function describeControlPointResponse(data: Uint8Array): string {
  if (data.length < 3 || data[0] !== RESPONSE_OPCODE) {
    return `Onbekende indicatie [${Array.from(data)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')}]`;
  }
  const opName = REQUEST_NAMES[data[1]] ?? `0x${data[1].toString(16)}`;
  const resultName = RESULT_NAMES[data[2]] ?? `0x${data[2].toString(16)}`;
  return `Antwoord op ${opName}: ${resultName}`;
}

/**
 * Returns a human-readable Dutch description of an FTMS Fitness Machine Status notification.
 */
export function describeFitnessStatus(data: Uint8Array): string {
  if (data.length < 1) return 'Lege status';
  switch (data[0]) {
    case STATUS_RESET:
      return 'Machine gereset';
    case STATUS_STOPPED_PAUSED:
      return 'Gestopt / gepauzeerd';
    case STATUS_STOPPED_BY_USER:
      return 'Gestopt door gebruiker';
    case STATUS_STARTED_RESUMED:
      return 'Gestart / hervat';
    case STATUS_TARGET_RESISTANCE_CHANGED: {
      if (data.length >= 3) {
        const percent = (data[1] | (data[2] << 8)) / 10;
        return `Weerstand gewijzigd → ${percent}%`;
      }
      return 'Weerstand gewijzigd';
    }
    case STATUS_TARGET_POWER_CHANGED: {
      if (data.length >= 3) {
        const raw = data[1] | (data[2] << 8);
        const watts = raw > 0x7fff ? raw - 0x10000 : raw;
        return `Power gewijzigd → ${watts}W`;
      }
      return 'Power gewijzigd';
    }
    case STATUS_CONTROL_PERMISSION_LOST:
      return 'Control permission verloren';
    default:
      return `Status 0x${data[0].toString(16).padStart(2, '0')}`;
  }
}
