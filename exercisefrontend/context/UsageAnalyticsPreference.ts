import {createContext, useContext} from 'react';

export const UsageAnalyticsPreference = createContext<{
  enabled: boolean;
  saving: boolean;
  setEnabled: (enabled: boolean) => void;
} | undefined>(undefined);

export function useUsageAnalyticsPreference() {
  return useContext(UsageAnalyticsPreference);
}
