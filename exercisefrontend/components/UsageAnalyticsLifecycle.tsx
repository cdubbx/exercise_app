import React, {useEffect, useRef, useState, type PropsWithChildren} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Alert, AppState} from 'react-native';
import {UsageAnalyticsPreference} from '../context/UsageAnalyticsPreference';
import {usageAnalyticsConsentKey} from '../services/usageAnalyticsConfig';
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

export default function UsageAnalyticsLifecycle({children}: PropsWithChildren) {
  const {user, isAuthenticated, reconnectCount} = useUserContext();
  const ownerId = usageAnalyticsEnabled && isAuthenticated ? user?.id : undefined;
  const owner = useRef(ownerId);
  owner.current = ownerId;
  const [preference, setPreference] = useState<{id: string; enabled: boolean}>();
  const write = useRef<string>();
  const [saving, setSaving] = useState(false);
  const consent = preference?.id === ownerId && preference?.enabled === true;

  useEffect(() => {
    let active = true;
    setPreference(undefined);
    if (ownerId) {
      void AsyncStorage.getItem(usageAnalyticsConsentKey(ownerId)).then(value => {
        if (active) {
          setPreference({id: ownerId, enabled: value === 'yes'});
        }
      }).catch(() => {
        if (active) {
          setPreference({id: ownerId, enabled: false});
        }
      });
    }
    return () => { active = false; };
  }, [ownerId]);

  const setEnabled = (enabled: boolean) => {
    if (!ownerId || write.current) {
      return;
    }
    write.current = ownerId;
    setSaving(true);
    if (!enabled) {
      setUsageAccount(undefined, false);
      setPreference({id: ownerId, enabled: false});
    }
    void AsyncStorage.setItem(usageAnalyticsConsentKey(ownerId), enabled ? 'yes' : 'no').then(() => {
      if (owner.current === ownerId) {
        setPreference({id: ownerId, enabled});
      }
    }).catch(() => {
      if (owner.current === ownerId) {
        Alert.alert('Could not save your preference', 'Please try again in Settings.');
      }
    }).finally(() => {
      write.current = undefined;
      setSaving(false);
    });
  };

  useEffect(() => {
    if (!usageAnalyticsEnabled) {
      return;
    }
    if (navigationRef.isReady()) {
      setUsageScreen(navigationRef.getCurrentRoute()?.name);
    }
    setUsageAccount(consent ? ownerId : undefined, AppState.currentState === 'active');
  }, [consent, ownerId]);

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

  const value = ownerId && preference?.id === ownerId ? {enabled: consent, saving, setEnabled} : undefined;
  return <UsageAnalyticsPreference.Provider value={value}>{children}</UsageAnalyticsPreference.Provider>;
}
