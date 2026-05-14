import React, { useCallback, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import * as Application from 'expo-application';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Switch } from '../../components/ui/switch';
import { loadPresets, savePresets, PRESET_TRANSLATION_KEYS } from '../../src/store/presets';
import { loadDebuggingEnabled, saveDebuggingEnabled } from '../../src/store/settings';
import { Preset, PresetType } from '../../src/types';

function remapValue(value: number, from: PresetType, to: PresetType): number {
  if (from === to) return value;
  if (from === 'resistance') {
    // 0–100% → 50–500 W, rounded to nearest 5
    return Math.round((50 + (value / 100) * 450) / 5) * 5;
  }
  // 50–500 W → 0–100%, rounded to nearest 1
  return Math.max(0, Math.min(100, Math.round(((value - 50) / 450) * 100)));
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [debuggingEnabled, setDebuggingEnabled] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadPresets().then(setPresets);
      loadDebuggingEnabled().then(setDebuggingEnabled);
    }, []),
  );

  const globalType: PresetType = presets[0]?.type ?? 'resistance';

  const handleTypeChange = useCallback(
    async (isPower: boolean) => {
      const newType: PresetType = isPower ? 'power' : 'resistance';
      if (newType === globalType) return;
      const updated = presets.map((p) => ({
        ...p,
        type: newType,
        value: remapValue(p.value, globalType, newType),
      }));
      setPresets(updated);
      await savePresets(updated);
    },
    [presets, globalType],
  );

  const handleDebuggingChange = useCallback(async (enabled: boolean) => {
    setDebuggingEnabled(enabled);
    await saveDebuggingEnabled(enabled);
  }, []);

  const presetName = (p: Preset) => p.name ?? t(PRESET_TRANSLATION_KEYS[p.id]);
  const valueLabel = (p: Preset) =>
    p.type === 'resistance'
      ? `${p.value}${t('settings.resistanceUnit')}`
      : `${p.value}${t('settings.wattsUnit')}`;

  const sectionHeader = (label: string) => (
    <Text className="text-slate-500 text-xs font-semibold uppercase tracking-widest px-1 mb-2">
      {label}
    </Text>
  );

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <View className="flex-row items-center justify-between px-5 py-3">
        <TouchableOpacity onPress={() => router.back()} testID="back-button">
          <Text className="text-blue-400 text-base">{t('settings.back')}</Text>
        </TouchableOpacity>
        <Text className="text-slate-200 text-base font-bold">{t('settings.title')}</Text>
        <View className="w-12" />
      </View>

      <ScrollView contentContainerClassName="px-4 pt-4 gap-6 pb-8">
        {/* Section: Buttons */}
        <View className="gap-2">
          {sectionHeader(t('settings.sections.buttons'))}

          {/* Global type switch */}
          <View className="flex-row items-center justify-center gap-3 bg-[#1e2a3a] rounded-xl px-4 py-3 mb-1">
            <Text
              className={`text-base font-semibold ${globalType !== 'resistance' ? 'text-slate-500' : 'text-slate-200'}`}
            >
              {t('settings.presetTypes.resistance')}
            </Text>
            <Switch
              checked={globalType === 'power'}
              onCheckedChange={handleTypeChange}
              testID="global-type-switch"
            />
            <Text
              className={`text-base font-semibold ${globalType !== 'power' ? 'text-slate-500' : 'text-slate-200'}`}
            >
              {t('settings.presetTypes.power')}
            </Text>
          </View>

          {/* Preset list */}
          {presets.map((item) => (
            <TouchableOpacity
              key={item.id}
              className="flex-row justify-between items-center bg-[#1e2a3a] rounded-xl p-4"
              onPress={() => router.push(`/settings/${item.id}`)}
              testID={`preset-row-${item.id}`}
            >
              <View>
                <Text className="text-slate-200 text-base font-bold">{presetName(item)}</Text>
                <Text className="text-slate-500 text-sm mt-0.5">{valueLabel(item)}</Text>
              </View>
              <Text className="text-slate-500 text-xl">›</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Section: Overig */}
        <View className="gap-2">
          {sectionHeader(t('settings.sections.other'))}

          <View className="flex-row items-center justify-between bg-[#1e2a3a] rounded-xl px-4 py-3">
            <Text className="text-slate-200 text-base">{t('settings.debugging')}</Text>
            <Switch
              checked={debuggingEnabled}
              onCheckedChange={handleDebuggingChange}
              testID="debugging-switch"
            />
          </View>
        </View>

        {/* Section: Version */}
        <View className="gap-2">
          {sectionHeader(
            t('settings.appVersion', {
              version: Application.nativeApplicationVersion ?? '—',
              build: Application.nativeBuildVersion ?? '—',
            }),
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
