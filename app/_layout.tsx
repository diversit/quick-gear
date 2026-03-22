import '../src/shim';
import '../global.css';
import '../src/i18n';
import React from 'react';
import { Stack } from 'expo-router';
import { FtmsProvider, createFtmsService } from '../src/ble/BleContext';

const ftmsService = createFtmsService();

export default function RootLayout() {
  return (
    <FtmsProvider service={ftmsService}>
      <Stack screenOptions={{ headerShown: false }} />
    </FtmsProvider>
  );
}
