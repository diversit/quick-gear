import { BikeData, BleDevice, BleLogEntry, ConnectionState, DeviceFeatures } from '../types';
import { BleService } from '../ble/BleService';
import {
  FTMS_SERVICE_UUID,
  CONTROL_POINT_UUID,
  FITNESS_MACHINE_STATUS_UUID,
  FITNESS_MACHINE_FEATURE_UUID,
  FITNESS_MACHINE_FEATURE_LENGTH,
  INDOOR_BIKE_DATA_UUID,
  SUPPORTED_RESISTANCE_RANGE_UUID,
  OPCODE_SET_RESISTANCE,
  RESULT_CONTROL_NOT_PERMITTED,
  STATUS_CONTROL_PERMISSION_LOST,
  SUPPORTED_RESISTANCE_RANGE_LENGTH,
  FEATURE_BIT_CADENCE,
  FEATURE_BIT_POWER,
} from './constants';
import {
  buildResistanceCommand,
  buildPowerCommand,
  buildRequestControlCommand,
  parseIndoorBikeData,
  parseControlPointResponse,
} from './commands';
import { describeCommand, describeControlPointResponse, describeFitnessStatus } from './logging';
import { IFtmsService } from './IFtmsService';

let logIdCounter = 0;
function makeEntry(direction: '→' | '←' | '·', message: string): BleLogEntry {
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  return { id: ++logIdCounter, time, direction, message };
}

export class FtmsService implements IFtmsService {
  private bikeDataListeners: Array<(data: BikeData) => void> = [];
  private logListeners: Array<(entry: BleLogEntry) => void> = [];
  private deviceFeaturesListeners: Array<(features: DeviceFeatures) => void> = [];
  private resistanceMin = 0;
  private resistanceMax: number | null = null;
  private unsubscribeControlPoint: (() => void) | null = null;
  private unsubscribeFmStatus: (() => void) | null = null;
  private unsubscribeIndoorBikeData: (() => void) | null = null;

  constructor(private ble: BleService) {
    // When device disconnects, clean up state
    this.ble.onConnectionStateChange((state: ConnectionState) => {
      if (state === 'disconnected') {
        this.cleanupSubscriptions();
        this.resistanceMax = null;
      }
    });
  }

  async scan(onDeviceFound: (device: BleDevice) => void): Promise<() => void> {
    return this.ble.scan(FTMS_SERVICE_UUID, onDeviceFound);
  }

  async connectToDevice(deviceId: string): Promise<void> {
    await this.ble.connectToDevice(deviceId);
    await this.setupFtmsSession();
  }

  async disconnect(): Promise<void> {
    await this.ble.disconnect();
  }

  async setResistance(percent: number): Promise<void> {
    const baseCommand = buildResistanceCommand(percent);
    const wireValue = baseCommand[1] | (baseCommand[2] << 8);

    let command: Uint8Array;
    let logMessage: string;

    if (this.resistanceMax !== null) {
      const remapped = Math.round(
        this.resistanceMin + (wireValue / 1000) * (this.resistanceMax - this.resistanceMin),
      );
      const clamped = Math.max(this.resistanceMin, Math.min(this.resistanceMax, remapped));
      command = new Uint8Array([OPCODE_SET_RESISTANCE, clamped & 0xff, (clamped >> 8) & 0xff]);
      const pct = Math.round(wireValue / 10);
      logMessage = `Set Resistance ${pct}% → wire ${clamped} (range ${this.resistanceMin}–${this.resistanceMax})`;
    } else {
      command = baseCommand;
      logMessage = describeCommand(command);
    }

    this.emitLog(makeEntry('→', logMessage));
    await this.ble.writeCharacteristic(FTMS_SERVICE_UUID, CONTROL_POINT_UUID, command);
  }

  async setPower(watts: number): Promise<void> {
    const command = buildPowerCommand(watts);
    this.emitLog(makeEntry('→', describeCommand(command)));
    await this.ble.writeCharacteristic(FTMS_SERVICE_UUID, CONTROL_POINT_UUID, command);
  }

  onConnectionStateChange(callback: (state: ConnectionState) => void): () => void {
    return this.ble.onConnectionStateChange(callback);
  }

  onBikeData(callback: (data: BikeData) => void): () => void {
    this.bikeDataListeners.push(callback);
    return () => {
      this.bikeDataListeners = this.bikeDataListeners.filter((l) => l !== callback);
    };
  }

  onLogEntry(callback: (entry: BleLogEntry) => void): () => void {
    this.logListeners.push(callback);
    return () => {
      this.logListeners = this.logListeners.filter((l) => l !== callback);
    };
  }

  onDeviceFeatures(callback: (features: DeviceFeatures) => void): () => void {
    this.deviceFeaturesListeners.push(callback);
    return () => {
      this.deviceFeaturesListeners = this.deviceFeaturesListeners.filter((l) => l !== callback);
    };
  }

  private emitLog(entry: BleLogEntry): void {
    for (const listener of this.logListeners) {
      listener(entry);
    }
  }

  private emitBikeData(data: BikeData): void {
    for (const listener of this.bikeDataListeners) {
      listener(data);
    }
  }

  private emitDeviceFeatures(features: DeviceFeatures): void {
    for (const listener of this.deviceFeaturesListeners) {
      listener(features);
    }
  }

  private cleanupSubscriptions(): void {
    if (this.unsubscribeControlPoint !== null) {
      this.unsubscribeControlPoint();
      this.unsubscribeControlPoint = null;
    }
    if (this.unsubscribeFmStatus !== null) {
      this.unsubscribeFmStatus();
      this.unsubscribeFmStatus = null;
    }
    if (this.unsubscribeIndoorBikeData !== null) {
      this.unsubscribeIndoorBikeData();
      this.unsubscribeIndoorBikeData = null;
    }
  }

  private async setupFtmsSession(): Promise<void> {
    try {
      // Clean up any subscriptions from a previous session
      this.cleanupSubscriptions();

      // 1. Subscribe to Control Point indications
      this.unsubscribeControlPoint = this.ble.subscribeCharacteristic(
        FTMS_SERVICE_UUID,
        CONTROL_POINT_UUID,
        (data: Uint8Array | null, error: Error | null) => {
          if (error || !data) return;
          const response = parseControlPointResponse(data);
          this.emitLog(makeEntry('←', describeControlPointResponse(data)));
          if (response && response.resultCode === RESULT_CONTROL_NOT_PERMITTED) {
            this.requestControl();
          }
        },
      );

      // 2. Subscribe to Fitness Machine Status
      this.unsubscribeFmStatus = this.ble.subscribeCharacteristic(
        FTMS_SERVICE_UUID,
        FITNESS_MACHINE_STATUS_UUID,
        (data: Uint8Array | null, error: Error | null) => {
          if (error || !data) return;
          this.emitLog(makeEntry('←', describeFitnessStatus(data)));
          if (data[0] === STATUS_CONTROL_PERMISSION_LOST) {
            this.requestControl();
          }
        },
      );

      // 3. Read Fitness Machine Feature (0x2ACC): check cadence and power support
      try {
        const featureData = await this.ble.readCharacteristic(
          FTMS_SERVICE_UUID,
          FITNESS_MACHINE_FEATURE_UUID,
        );
        if (featureData.length >= FITNESS_MACHINE_FEATURE_LENGTH) {
          const fmFeatures =
            featureData[0] |
            (featureData[1] << 8) |
            (featureData[2] << 16) |
            (featureData[3] << 24);
          const supportsRpm = (fmFeatures & (1 << FEATURE_BIT_CADENCE)) !== 0;
          const supportsWatts = (fmFeatures & (1 << FEATURE_BIT_POWER)) !== 0;
          this.emitLog(
            makeEntry(
              '·',
              `Fitness Machine Features: RPM ${supportsRpm ? '✓' : '✗'}  Watts ${supportsWatts ? '✓' : '✗'}`,
            ),
          );
          this.emitDeviceFeatures({ supportsRpm, supportsWatts });
        } else {
          this.emitLog(makeEntry('·', 'Fitness Machine Feature (0x2ACC): onvoldoende data'));
          this.emitDeviceFeatures({ supportsRpm: false, supportsWatts: false });
        }
      } catch {
        this.emitLog(makeEntry('·', 'Fitness Machine Feature (0x2ACC): niet beschikbaar'));
        this.emitDeviceFeatures({ supportsRpm: false, supportsWatts: false });
      }

      // 5. Read resistance range
      try {
        const rangeData = await this.ble.readCharacteristic(
          FTMS_SERVICE_UUID,
          SUPPORTED_RESISTANCE_RANGE_UUID,
        );
        if (rangeData.length >= SUPPORTED_RESISTANCE_RANGE_LENGTH) {
          // SINT16 LE min, SINT16 LE max, UINT16 LE increment
          const minRaw = rangeData[0] | (rangeData[1] << 8);
          const maxRaw = rangeData[2] | (rangeData[3] << 8);
          const incRaw = rangeData[4] | (rangeData[5] << 8);
          const min = minRaw > 0x7fff ? minRaw - 0x10000 : minRaw;
          const max = maxRaw > 0x7fff ? maxRaw - 0x10000 : maxRaw;
          this.resistanceMin = min;
          this.resistanceMax = max;
          this.emitLog(makeEntry('·', `Resistance range: ${min}–${max}, increment: ${incRaw}`));
        }
      } catch {
        this.emitLog(makeEntry('·', 'Resistance range (0x2AD6): niet beschikbaar'));
      }

      // 6. Request control
      await this.requestControl();

      // 7. Subscribe to Indoor Bike Data notifications (0x2AD2) (CCCD 0x0100 written by ble-plx internally)
      this.emitLog(makeEntry('→', 'Indoor Bike Data notificaties inschakelen (CCCD 0x0100)'));
      let bikeDataConfirmed = false;
      this.unsubscribeIndoorBikeData = this.ble.subscribeCharacteristic(
        FTMS_SERVICE_UUID,
        INDOOR_BIKE_DATA_UUID,
        (data: Uint8Array | null, error: Error | null) => {
          if (error) {
            this.emitLog(makeEntry('·', `Indoor Bike Data notificatie fout: ${error.message}`));
            return;
          }
          if (!data) return;
          if (!bikeDataConfirmed) {
            bikeDataConfirmed = true;
            this.emitLog(makeEntry('←', 'Indoor Bike Data CCCD bevestigd, notificaties actief'));
          }
          const bikeData = parseIndoorBikeData(data);
          this.emitBikeData(bikeData);
        },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.emitLog(makeEntry('·', message));
      throw err;
    }
  }

  private async requestControl(): Promise<void> {
    this.emitLog(makeEntry('→', 'Request Control'));
    try {
      await this.ble.writeCharacteristic(
        FTMS_SERVICE_UUID,
        CONTROL_POINT_UUID,
        buildRequestControlCommand(),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.emitLog(makeEntry('·', message));
    }
  }

}
