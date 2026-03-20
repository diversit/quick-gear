import React, { createContext, useContext } from 'react';
import { BleService } from './BleService';
import { MockBleService } from './MockBleService';

const BleContext = createContext<BleService | null>(null);

export function useBle(): BleService {
  const service = useContext(BleContext);
  if (!service) throw new Error('useBle must be used within BleProvider');
  return service;
}

export const BleProvider: React.FC<{
  service: BleService;
  children: React.ReactNode;
}> = ({ service, children }) => (
  <BleContext.Provider value={service}>{children}</BleContext.Provider>
);

export function createBleService(): BleService {
  if (process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true') {
    return new MockBleService();
  }
  // Lazy import avoids crashing in simulator/mock builds
  const { RealBleService } = require('./RealBleService');
  return new RealBleService();
}
