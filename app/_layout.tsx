import '../src/shim';
import '../global.css';
import '../src/i18n';
import React from 'react';
import { Stack } from 'expo-router';
import { BleProvider, createBleService } from '../src/ble/BleContext';

const bleService = createBleService();

export default function RootLayout() {
  return (
    <BleProvider service={bleService}>
      <Stack screenOptions={{ headerShown: false }} />
    </BleProvider>
  );
}
