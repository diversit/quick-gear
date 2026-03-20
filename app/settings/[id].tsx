import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Switch } from '../../components/ui/switch';
import { loadPresets, savePresets } from '../../src/store/presets';
import { Preset, PresetType } from '../../src/types';

export default function PresetDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const [preset, setPreset] = useState<Preset | null>(null);
  const [allPresets, setAllPresets] = useState<Preset[]>([]);
  const presetRef = useRef(preset);
  const allPresetsRef = useRef(allPresets);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    allPresetsRef.current = allPresets;
  }, [allPresets]);

  useEffect(() => {
    loadPresets().then((ps) => {
      setAllPresets(ps);
      setPreset(ps.find((p) => p.id === Number(id)) ?? null);
    });
  }, [id]);

  // Intercept all back navigation (button tap AND swipe-back gesture) to save first
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      const current = presetRef.current;
      const all = allPresetsRef.current;
      if (!current) return;
      e.preventDefault();
      const updated = all.map((p) => (p.id === current.id ? current : p));
      savePresets(updated).then(() => {
        navigation.dispatch(e.data.action);
      });
    });
    return unsubscribe;
  }, [navigation]);

  const handleBack = useCallback(() => {
    router.back();
  }, []);

  if (!preset) return null;

  const isResistance = preset.type === 'resistance';
  const sliderMin = isResistance ? 0 : 50;
  const sliderMax = isResistance ? 100 : 500;
  const sliderStep = isResistance ? 1 : 5;

  return (
    <SafeAreaView className="flex-1 bg-[#0f0f1a]">
      <View className="px-5 py-3">
        <TouchableOpacity onPress={handleBack} testID="detail-back-button">
          <Text className="text-blue-400 text-base">{t('settings.back')}</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-6 pt-4 gap-4">
        {/* Name */}
        <Text className="text-slate-400 text-xs font-semibold uppercase tracking-widest">
          {t('presetDetail.namePlaceholder')}
        </Text>
        <TextInput
          className="bg-[#1e2a3a] text-slate-200 text-lg font-bold rounded-xl px-4 py-3"
          value={preset.name}
          onChangeText={(name) => setPreset({ ...preset, name })}
          placeholderTextColor="#475569"
          testID="preset-name-input"
        />

        {/* Type toggle using React Native Reusables Switch */}
        <View className="flex-row items-center gap-3">
          <Text
            className={`text-base font-semibold ${!isResistance ? 'text-slate-500' : 'text-slate-200'}`}
          >
            {t('settings.presetTypes.resistance')}
          </Text>
          <Switch
            checked={!isResistance}
            onCheckedChange={(isPower) =>
              setPreset({
                ...preset,
                type: (isPower ? 'power' : 'resistance') as PresetType,
                value: isPower ? 200 : 50,
              })
            }
            testID="type-switch"
          />
          <Text
            className={`text-base font-semibold ${isResistance ? 'text-slate-500' : 'text-slate-200'}`}
          >
            {t('settings.presetTypes.power')}
          </Text>
        </View>

        {/* Value display */}
        <Text className="text-blue-400 text-5xl font-black text-center">
          {preset.value}
          {isResistance ? t('settings.resistanceUnit') : t('settings.wattsUnit')}
        </Text>

        {/* Slider */}
        <Slider
          style={{ width: '100%', height: 40 }}
          minimumValue={sliderMin}
          maximumValue={sliderMax}
          step={sliderStep}
          value={preset.value}
          onValueChange={(value) => setPreset({ ...preset, value: Math.round(value) })}
          minimumTrackTintColor="#3b82f6"
          maximumTrackTintColor="#1e3a5f"
          thumbTintColor="#60a5fa"
          testID="value-slider"
        />
      </View>
    </SafeAreaView>
  );
}
