import React, { createContext, useContext } from 'react';
import { IFtmsService } from '../ftms/IFtmsService';
import { FtmsService } from '../ftms/FtmsService';
import { MockFtmsService } from '../ftms/MockFtmsService';

const FtmsContext = createContext<IFtmsService | null>(null);

export function useFtms(): IFtmsService {
  const service = useContext(FtmsContext);
  if (!service) throw new Error('useFtms must be used within FtmsProvider');
  return service;
}

export const FtmsProvider: React.FC<{
  service: IFtmsService;
  children: React.ReactNode;
}> = ({ service, children }) => (
  <FtmsContext.Provider value={service}>{children}</FtmsContext.Provider>
);

export function createFtmsService(): IFtmsService {
  if (process.env.EXPO_PUBLIC_USE_MOCK_BLE === 'true') {
    return new MockFtmsService();
  }
  // Lazy require to avoid crashing in simulator/mock builds
  const { RealBleService } = require('./RealBleService');
  return new FtmsService(new RealBleService());
}
