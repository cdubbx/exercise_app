import {USAGE_ANALYTICS_APP_VERSION} from '@env';

export const analyticsAppVersion = USAGE_ANALYTICS_APP_VERSION || '';

export const usageAnalyticsConsentKey = (accountId: string) => `usage-analytics-consent-v1:${accountId}`;
