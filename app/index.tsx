import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useBle } from '../src/ble/BleContext';
import { buildPowerCommand, buildResistanceCommand } from '../src/ble/ftms';
import { loadPresets } from '../src/store/presets';
import { ConnectionState, Preset } from '../src/types';

export default function HomeScreen() {
  const { t } = useTranslation();
  const ble = useBle();
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<number | null>(null);

  useEffect(() => {
    const unsubscribe = ble.onConnectionStateChange(setConnectionState);
    return unsubscribe;
  }, [ble]);

  useFocusEffect(
    useCallback(() => {
      loadPresets().then(setPresets);
    }, []),
  );

  const handleConnect = useCallback(async () => {
    try {
      await ble.connect();
    } catch {
      Alert.alert(t('home.connectError.title'), t('home.connectError.message'));
    }
  }, [ble, t]);

  const handleSelectPreset = useCallback(
    async (preset: Preset) => {
      if (connectionState !== 'connected') return;
      const command =
        preset.type === 'resistance'
          ? buildResistanceCommand(preset.value)
          : buildPowerCommand(preset.value);
      try {
        await ble.writeCommand(command);
        setActivePresetId(preset.id);
      } catch {
        // Command failed — do not update active preset
      }
    },
    [ble, connectionState],
  );

  const statusLabel =
    connectionState === 'connected'
      ? `● ${t('home.status.connected')} · ${t('home.deviceName')}`
      : connectionState === 'scanning'
        ? t('home.status.scanning')
        : t('home.status.disconnected');

  const statusColor =
    connectionState === 'connected'
      ? '#4ade80'
      : connectionState === 'scanning'
        ? '#facc15'
        : '#ef4444';

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View className="flex-row justify-between items-center px-5 py-3">
        <Text className="text-sm font-semibold" style={{ color: statusColor }}>
          {statusLabel}
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/settings')}
          accessibilityLabel={t('settings.title')}
          testID="settings-button"
        >
          <Text className="text-2xl">⚙️</Text>
        </TouchableOpacity>
      </View>

      {/* Disconnected: show connect button */}
      {connectionState === 'disconnected' ? (
        <View className="flex-1 justify-center items-center">
          <TouchableOpacity
            className="bg-blue-700 py-5 px-16 rounded-2xl"
            onPress={handleConnect}
            testID="connect-button"
          >
            <Text className="text-white text-xl font-extrabold">{t('home.connectButton')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View className="flex-1 px-4 pb-4 gap-2">
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            const valueLabel =
              preset.type === 'resistance'
                ? `${preset.value}${t('settings.resistanceUnit')}`
                : `${preset.value}${t('settings.wattsUnit')}`;
            return (
              <TouchableOpacity
                key={preset.id}
                className={`flex-1 rounded-2xl justify-center items-center border ${
                  isActive ? 'bg-blue-700 border-blue-500' : 'bg-[#1e2a3a] border-[#2d3a4a]'
                }`}
                onPress={() => handleSelectPreset(preset)}
                disabled={connectionState !== 'connected'}
                testID={`preset-button-${preset.id}`}
                accessibilityLabel={preset.name}
              >
                <Text
                  className={`text-xl font-extrabold ${isActive ? 'text-white' : 'text-slate-200'}`}
                >
                  {preset.name}
                </Text>
                <Text className={`text-sm mt-1 ${isActive ? 'text-blue-200' : 'text-slate-500'}`}>
                  {valueLabel}
                </Text>
              </TouchableOpacity>
            );
          })}

          {/* Force disconnect button — only visible in mock builds for Maestro testing */}
          {process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true' && (
            <TouchableOpacity
              className="py-3 items-center"
              onPress={() => ble.disconnect()}
              testID="force-disconnect-button"
            >
              <Text className="text-slate-600 text-xs">Force Disconnect (test)</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}
