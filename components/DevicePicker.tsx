import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFtms } from '../src/ble/BleContext';
import { BleDevice } from '../src/types';

function rssiToBars(rssi: number): number {
  if (rssi > -60) return 3;
  if (rssi >= -80) return 2;
  return 1;
}

function RssiBars({ rssi }: { rssi: number }) {
  const bars = rssiToBars(rssi);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
      {[1, 2, 3].map((n) => (
        <View
          key={n}
          style={{
            height: n * 4 + 4,
            width: 5,
            borderRadius: 2,
            backgroundColor: n <= bars ? '#60a5fa' : '#334155',
          }}
        />
      ))}
    </View>
  );
}

interface DevicePickerProps {
  visible: boolean;
  reconnectErrorName?: string | null;
  connectError?: boolean;
  onSelectDevice: (device: BleDevice) => void;
  onDismiss: () => void;
  /** Called when scan() throws (e.g. Bluetooth off). Parent handles the Alert. */
  onScanError: () => void;
}

export function DevicePicker({
  visible,
  reconnectErrorName,
  connectError,
  onSelectDevice,
  onDismiss,
  onScanError,
}: DevicePickerProps) {
  const { t } = useTranslation();
  const ftms = useFtms();
  const [devices, setDevices] = useState<BleDevice[]>([]);
  const [timedOut, setTimedOut] = useState(false);
  const stopScanRef = useRef<(() => void) | null>(null);
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startScan = useCallback(async () => {
    setDevices([]);
    setTimedOut(false);

    // Set timeout before awaiting scan() so it is always running during the
    // empty-list phase. Cleared on first device found (no-devices case
    // irrelevant once devices appear).
    scanTimeoutRef.current = setTimeout(() => setTimedOut(true), 15_000);

    try {
      const stop = await ftms.scan((device) => {
        if (scanTimeoutRef.current) {
          clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = null;
        }
        setDevices((prev) => {
          if (prev.find((d) => d.id === device.id)) return prev;
          return [...prev, device];
        });
      });
      stopScanRef.current = stop;
    } catch {
      // scan() threw — most likely BLUETOOTH_OFF. Close picker and let parent show Alert.
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      onScanError();
    }
  }, [ftms, onScanError]);

  useEffect(() => {
    if (!visible) return;
    startScan();
    return () => {
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
      stopScanRef.current?.();
      stopScanRef.current = null;
    };
  }, [visible, startScan]);

  const handleDismiss = useCallback(() => {
    stopScanRef.current?.();
    stopScanRef.current = null;
    onDismiss();
  }, [onDismiss]);

  const handleSelect = useCallback(
    (device: BleDevice) => {
      // Do NOT call stopScanRef — connectToDevice() stops the scan internally
      stopScanRef.current = null;
      onSelectDevice(device);
    },
    [onSelectDevice],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleDismiss}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <TouchableOpacity
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }}
        activeOpacity={1}
        onPress={handleDismiss}
        testID="device-picker-backdrop"
      />

      {/* Sheet */}
      <View
        style={{
          backgroundColor: '#1a1a2e',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 32,
        }}
        testID="device-picker-sheet"
      >
        <Text
          style={{
            color: '#e2e8f0',
            fontSize: 18,
            fontWeight: 'bold',
            textAlign: 'center',
            marginBottom: 16,
          }}
        >
          {t('home.devicePicker.title')}
        </Text>

        {reconnectErrorName ? (
          <Text
            style={{ color: '#fbbf24', fontSize: 14, textAlign: 'center', marginBottom: 12 }}
            testID="reconnect-error-banner"
          >
            {t('home.devicePicker.reconnectError', { name: reconnectErrorName })}
          </Text>
        ) : null}

        {connectError ? (
          <Text
            style={{ color: '#fbbf24', fontSize: 14, textAlign: 'center', marginBottom: 12 }}
            testID="connect-error-banner"
          >
            {t('home.devicePicker.connectError')}
          </Text>
        ) : null}

        {devices.length === 0 && !timedOut ? (
          <ActivityIndicator
            size="large"
            color="#60a5fa"
            style={{ marginVertical: 24 }}
            testID="scanner-loading"
          />
        ) : null}

        {timedOut && devices.length === 0 ? (
          <View style={{ alignItems: 'center', marginVertical: 24, gap: 12 }}>
            <Text style={{ color: '#94a3b8' }}>{t('home.devicePicker.noDevices')}</Text>
            <TouchableOpacity
              style={{
                backgroundColor: '#1d4ed8',
                paddingVertical: 12,
                paddingHorizontal: 32,
                borderRadius: 12,
              }}
              onPress={startScan}
              testID="retry-scan-button"
            >
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                {t('home.devicePicker.retry')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {devices.map((device) => (
          <TouchableOpacity
            key={device.id}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: '#1e2a3a',
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 16,
              marginBottom: 8,
            }}
            onPress={() => handleSelect(device)}
            testID={`device-row-${device.id}`}
          >
            <Text style={{ color: '#e2e8f0', fontWeight: 'bold', fontSize: 16 }}>
              {device.name}
            </Text>
            <RssiBars rssi={device.rssi} />
          </TouchableOpacity>
        ))}
      </View>
    </Modal>
  );
}
