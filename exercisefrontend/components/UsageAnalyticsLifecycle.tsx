import {useEffect} from 'react';
import {AppState} from 'react-native';
import {useUserContext} from '../hooks/auth';
import {navigationRef} from '../services/navigation';
import {
  flushUsageEvents,
  setUsageAccount,
  setUsageForeground,
  setUsageScreen,
  usageAnalyticsEnabled,
  usageHeartbeat,
} from '../services/usageAnalytics';

export default function UsageAnalyticsLifecycle() {
  const {user, isAuthenticated, reconnectCount} = useUserContext();
  const ownerId = isAuthenticated ? user?.id : undefined;

  useEffect(() => {
    if (!usageAnalyticsEnabled) {
      return;
    }
    if (navigationRef.isReady()) {
      setUsageScreen(navigationRef.getCurrentRoute()?.name);
    }
    setUsageAccount(ownerId, AppState.currentState === 'active');
  }, [ownerId]);

  useEffect(() => {
    if (!usageAnalyticsEnabled) {
      return;
    }
    const listener = AppState.addEventListener('change', state => setUsageForeground(state === 'active'));
    const interval = setInterval(usageHeartbeat, 30_000);
    return () => {
      listener.remove();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (reconnectCount) {
      void flushUsageEvents();
    }
  }, [reconnectCount]);

  return null;
}
