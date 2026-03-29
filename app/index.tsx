import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useFtms } from '../src/ble/BleContext';
import { loadPresets, PRESET_TRANSLATION_KEYS } from '../src/store/presets';
import { loadLastDevice, saveLastDevice } from '../src/store/device';
import { loadDebuggingEnabled } from '../src/store/settings';

const LOG_MAX_ENTRIES = 200;
import { DevicePicker } from '../components/DevicePicker';
import {
  BikeData,
  BleDevice,
  BleLogEntry,
  ConnectionState,
  DeviceFeatures,
  Preset,
} from '../src/types';

export default function HomeScreen() {
  const { t } = useTranslation();
  const ftms = useFtms();
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [connectError, setConnectError] = useState(false);
  const [reconnectErrorName, setReconnectErrorName] = useState<string | null>(null);
  const [connectedDeviceName, setConnectedDeviceName] = useState<string | null>(null);
  const [bikeData, setBikeData] = useState<BikeData>({ rpm: null, watts: null });
  const [deviceFeatures, setDeviceFeatures] = useState<DeviceFeatures>({
    supportsRpm: false,
    supportsWatts: false,
  });
  const [logEntries, setLogEntries] = useState<BleLogEntry[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [debuggingEnabled, setDebuggingEnabled] = useState(false);
  const logScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const unsubscribe = ftms.onConnectionStateChange(setConnectionState);
    return unsubscribe;
  }, [ftms]);

  useEffect(() => {
    const unsubscribe = ftms.onBikeData(setBikeData);
    return unsubscribe;
  }, [ftms]);

  useEffect(() => {
    const unsubscribe = ftms.onDeviceFeatures(setDeviceFeatures);
    return unsubscribe;
  }, [ftms]);

  useEffect(() => {
    const unsubscribe = ftms.onLogEntry((entry) => {
      setLogEntries((prev) => [...prev.slice(-(LOG_MAX_ENTRIES - 1)), entry]);
      setTimeout(() => logScrollRef.current?.scrollToEnd({ animated: true }), 50);
    });
    return unsubscribe;
  }, [ftms]);

  // Auto-connect to last known device on mount
  useEffect(() => {
    loadLastDevice().then((stored) => {
      if (!stored) return;
      ftms
        .connectToDevice(stored.id)
        .then(() => setConnectedDeviceName(stored.name))
        .catch(() => {
          setReconnectErrorName(stored.name);
          setShowPicker(true);
        });
    });
  }, [ftms]);

  useFocusEffect(
    useCallback(() => {
      loadPresets().then(setPresets);
      loadDebuggingEnabled().then(setDebuggingEnabled);
    }, []),
  );

  const handleConnect = useCallback(() => {
    setConnectError(false);
    setReconnectErrorName(null);
    setShowPicker(true);
  }, []);

  const handleScanError = useCallback(() => {
    setShowPicker(false);
    Alert.alert(t('home.connectError.title'), t('home.connectError.message'));
  }, [t]);

  const handleDeviceSelected = useCallback(
    async (device: BleDevice) => {
      setShowPicker(false);
      setConnectError(false);
      setReconnectErrorName(null);
      try {
        await ftms.connectToDevice(device.id);
        await saveLastDevice({ id: device.id, name: device.name });
        setConnectedDeviceName(device.name);
      } catch {
        setConnectError(true);
        setShowPicker(true);
        return;
      }
      // Apply default preset after connect. Delay gives the trainer time to confirm
      // Request Control via the FTMS indication before we send the first command.
      const defaultPreset = presets.find((p) => p.id === 2);
      if (defaultPreset) {
        setActivePresetId(defaultPreset.id);
        await new Promise((r) => setTimeout(r, 500));
        try {
          if (defaultPreset.type === 'resistance') {
            await ftms.setResistance(defaultPreset.value);
          } else {
            await ftms.setPower(defaultPreset.value);
          }
        } catch {
          // Best-effort: if initial command fails the preset button is still highlighted
        }
      }
    },
    [ftms],
  );

  const handlePickerDismiss = useCallback(() => {
    setShowPicker(false);
    setConnectError(false);
    setReconnectErrorName(null);
  }, []);

  const statusLabel =
    connectionState === 'connected'
      ? `● ${t('home.status.connected')} · ${connectedDeviceName ?? ''}`
      : connectionState === 'connecting'
        ? t('home.status.connecting')
        : connectionState === 'scanning'
          ? t('home.status.scanning')
          : t('home.status.disconnected');

  const statusColor =
    connectionState === 'connected'
      ? '#4ade80'
      : connectionState === 'connecting' || connectionState === 'scanning'
        ? '#facc15'
        : '#ef4444';

  const showConnectButton = connectionState === 'disconnected';
  const showPresetGrid = connectionState === 'connecting' || connectionState === 'connected';
  const presetsDisabled = connectionState !== 'connected';

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View className="flex-row justify-between items-center px-5 py-3">
        <Text className="text-sm font-semibold" style={{ color: statusColor }}>
          {statusLabel}
        </Text>
        <View className="flex-row items-center gap-3">
          {debuggingEnabled && (
            <TouchableOpacity onPress={() => setShowLog((v) => !v)} testID="log-toggle-button">
              <Text
                className="text-xs font-bold px-2 py-1 rounded"
                style={{
                  color: showLog ? '#0f0f1a' : '#64748b',
                  backgroundColor: showLog ? '#facc15' : '#1e2a3a',
                }}
              >
                LOG
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => router.push('/settings')}
            accessibilityLabel={t('settings.title')}
            testID="settings-button"
          >
            <Ionicons name="settings-outline" size={24} color="#94a3b8" />
          </TouchableOpacity>
        </View>
      </View>

      {showConnectButton ? (
        <View className="flex-1 justify-center items-center">
          <TouchableOpacity
            className="bg-blue-700 py-5 px-16 rounded-2xl"
            onPress={handleConnect}
            testID="connect-button"
          >
            <Text className="text-white text-xl font-extrabold">{t('home.connectButton')}</Text>
          </TouchableOpacity>
        </View>
      ) : showPresetGrid ? (
        <View className="flex-1 px-4 pb-4 gap-2">
          {(deviceFeatures.supportsRpm || deviceFeatures.supportsWatts) && (
            <View className="flex-row gap-2 mb-1">
              {deviceFeatures.supportsRpm && (
                <View
                  className="flex-1 rounded-xl items-center py-3"
                  style={{ backgroundColor: '#1e2a3a' }}
                >
                  <Text className="text-2xl font-bold" style={{ color: '#e2e8f0' }}>
                    {bikeData.rpm !== null ? Math.round(bikeData.rpm) : '--'}
                  </Text>
                  <Text className="text-xs mt-1" style={{ color: '#64748b' }}>
                    RPM
                  </Text>
                </View>
              )}
              {deviceFeatures.supportsWatts && (
                <View
                  className="flex-1 rounded-xl items-center py-3"
                  style={{ backgroundColor: '#1e2a3a' }}
                >
                  <Text className="text-2xl font-bold" style={{ color: '#e2e8f0' }}>
                    {bikeData.watts !== null ? bikeData.watts : '--'}
                  </Text>
                  <Text className="text-xs mt-1" style={{ color: '#64748b' }}>
                    WATT
                  </Text>
                </View>
              )}
            </View>
          )}
          {[...presets].map((preset) => {
            const isActive = preset.id === activePresetId;
            const valueLabel =
              preset.type === 'resistance'
                ? `${preset.value}${t('settings.resistanceUnit')}`
                : `${preset.value}${t('settings.wattsUnit')}`;
            return (
              <TouchableOpacity
                key={preset.id}
                className="flex-1 rounded-2xl justify-center items-center border"
                style={{
                  backgroundColor: isActive ? '#1d4ed8' : '#1e2a3a',
                  borderColor: isActive ? '#3b82f6' : '#2d3a4a',
                }}
                onPress={async () => {
                  if (presetsDisabled) return;
                  try {
                    if (preset.type === 'resistance') {
                      await ftms.setResistance(preset.value);
                    } else {
                      await ftms.setPower(preset.value);
                    }
                    setActivePresetId(preset.id);
                  } catch {
                    // Command failed — do not update active preset
                  }
                }}
                disabled={presetsDisabled}
                testID={`preset-button-${preset.id}`}
                accessibilityLabel={preset.name ?? t(PRESET_TRANSLATION_KEYS[preset.id])}
              >
                <Text
                  className="text-xl font-extrabold"
                  style={{ color: isActive ? '#ffffff' : '#e2e8f0' }}
                >
                  {preset.name ?? t(PRESET_TRANSLATION_KEYS[preset.id])}
                </Text>
                <Text className="text-sm mt-1" style={{ color: isActive ? '#bfdbfe' : '#64748b' }}>
                  {valueLabel}
                </Text>
              </TouchableOpacity>
            );
          })}

          {process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true' && (
            <TouchableOpacity
              className="py-3 items-center"
              onPress={() => ftms.disconnect()}
              testID="force-disconnect-button"
            >
              <Text className="text-slate-600 text-xs">Force Disconnect (test)</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {showLog && debuggingEnabled && (
        <View
          style={{
            height: 200,
            backgroundColor: '#0a0a12',
            borderTopWidth: 1,
            borderTopColor: '#1e2a3a',
          }}
        >
          <View className="flex-row justify-between items-center px-3 py-1">
            <Text style={{ color: '#64748b', fontSize: 10 }}>BLE LOG</Text>
            <TouchableOpacity onPress={() => setLogEntries([])}>
              <Text style={{ color: '#64748b', fontSize: 10 }}>{t('home.log.clear')}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView ref={logScrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 8 }}>
            {logEntries.length === 0 && (
              <Text style={{ color: '#334155', fontSize: 11 }}>{t('home.log.empty')}</Text>
            )}
            {logEntries.map((entry) => (
              <Text
                key={entry.id}
                style={{ color: '#94a3b8', fontSize: 11, fontFamily: 'monospace', marginBottom: 2 }}
              >
                <Text style={{ color: '#475569' }}>{entry.time} </Text>
                <Text
                  style={{
                    color:
                      entry.direction === '→'
                        ? '#60a5fa'
                        : entry.direction === '←'
                          ? '#4ade80'
                          : '#f59e0b',
                  }}
                >
                  {entry.direction}
                </Text>{' '}
                {entry.message}
              </Text>
            ))}
          </ScrollView>
        </View>
      )}

      <DevicePicker
        visible={showPicker}
        reconnectErrorName={reconnectErrorName}
        connectError={connectError}
        onSelectDevice={handleDeviceSelected}
        onDismiss={handlePickerDismiss}
        onScanError={handleScanError}
      />
    </SafeAreaView>
  );
}
