import React, { useCallback, useState } from 'react';
import { FlatList, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { loadPresets } from '../../src/store/presets';
import { Preset } from '../../src/types';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<Preset[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadPresets().then(setPresets);
    }, []),
  );

  const valueLabel = (p: Preset) =>
    p.type === 'resistance'
      ? `${p.value}${t('settings.resistanceUnit')} ${t('settings.presetTypes.resistance')}`
      : `${p.value}${t('settings.wattsUnit')} ${t('settings.presetTypes.power')}`;

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <View className="flex-row items-center justify-between px-5 py-3">
        <TouchableOpacity onPress={() => router.back()} testID="back-button">
          <Text className="text-blue-400 text-base">{t('settings.back')}</Text>
        </TouchableOpacity>
        <Text className="text-slate-200 text-base font-bold">{t('settings.title')}</Text>
        <View className="w-12" />
      </View>

      <FlatList
        data={presets}
        keyExtractor={(p) => String(p.id)}
        contentContainerClassName="px-4 gap-2 pt-2"
        renderItem={({ item }) => (
          <TouchableOpacity
            className="flex-row justify-between items-center bg-[#1e2a3a] rounded-xl p-4"
            onPress={() => router.push(`/settings/${item.id}`)}
            testID={`preset-row-${item.id}`}
          >
            <View>
              <Text className="text-slate-200 text-base font-bold">{item.name}</Text>
              <Text className="text-slate-500 text-sm mt-0.5">{valueLabel(item)}</Text>
            </View>
            <Text className="text-slate-500 text-xl">›</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
