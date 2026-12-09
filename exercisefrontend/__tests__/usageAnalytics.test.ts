import {afterEach, beforeEach, expect, it, jest} from '@jest/globals';
jest.mock('../services/usageAnalyticsConfig', () => ({
  analyticsAppVersion: '1.1',
  usageAnalyticsConsentKey: (id: string) => `usage-analytics-consent-v1:${id}`,
}));
jest.mock('../services/api', () => {
  const mockGeneration = jest.fn(() => 1);
  return {API_URL: 'https://example.test/api', getSessionGeneration: mockGeneration};
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import {getSessionGeneration} from '../services/api';
import {
  beginUsageAction, flushUsageEvents, recordSuccessfulSignIn, setUsageAccount,
  setUsageForeground, setUsageScreen, usageHeartbeat,
} from '../services/usageAnalytics';

const keys = {account: 'exercise-user', other: 'other-user', queue: 'usage-analytics-v1:exercise-user'};
const clock = new Date('2026-12-08T12:00:00.000Z').getTime();
const mockFetch = jest.fn<typeof fetch>();
const date = (seconds: number) => jest.setSystemTime(clock + seconds * 1000);

async function drain() {
  for (let tick = 0; tick < 60; tick++) {
    await Promise.resolve();
  }
}
async function account(id = keys.account) {
  await AsyncStorage.multiSet([['access', 'access-token'], ['session-profile', JSON.stringify({id})]]);
  setUsageAccount(id, true);
  await drain();
}
async function readEvents() {
  await drain();
  return JSON.parse(await AsyncStorage.getItem(keys.queue) || '[]');
}

beforeEach(async () => {
  jest.useFakeTimers();
  date(0);
  jest.mocked(getSessionGeneration).mockReturnValue(1);
  setUsageAccount(undefined, false);
  setUsageScreen(undefined);
  await drain();
  await AsyncStorage.clear();
  mockFetch.mockReset().mockRejectedValue(new Error('offline'));
  global.fetch = mockFetch;
});
afterEach(() => {
  jest.useRealTimers();
});

it('keeps exactly five minutes of background time in the same session without counting it', async () => {
  setUsageScreen('Calendar');
  await account();
  date(10);
  setUsageForeground(false);
  date(310);
  setUsageForeground(true);
  date(320);
  setUsageForeground(false);
  date(621);
  setUsageForeground(true);
  date(631);
  usageHeartbeat();
  const events = await readEvents();
  const durations = events.filter((event: any) => event.feature === 'app');
  expect(durations.map((event: any) => event.duration_ms)).toEqual([10000, 10000, 10000]);
  expect(durations[0].session_id).toBe(durations[1].session_id);
  expect(durations[1].session_id).not.toBe(durations[2].session_id);
  expect(events.filter((event: any) => event.action === 'viewed')).toHaveLength(2);
});

it('queues scoped, paired events and removes them after an acknowledged retry', async () => {
  setUsageScreen('BotScreen');
  await AsyncStorage.setItem(`usage-analytics-consent-v1:${keys.account}`, 'yes');
  recordSuccessfulSignIn(keys.account);
  await account();
  beginUsageAction('chatbot', 'send_message')(true);
  const queued = await readEvents();
  expect(queued.map((event: any) => event.action)).toEqual(['viewed', 'completed', 'interacted', 'completed']);
  expect(queued[2].operation_id).toBe(queued[3].operation_id);
  expect(JSON.stringify(queued)).not.toContain(keys.account);
  date(31);
  mockFetch.mockImplementation(async (_url, request) => ({
    ok: true,
    json: async () => ({results: JSON.parse(String(request?.body)).events.map((_event: unknown, index: number) => ({index, status: 'accepted'}))}),
  } as Response));
  await flushUsageEvents();
  expect(await readEvents()).toEqual([]);
});

it('never sends the previous user’s queue using the next user’s token', async () => {
  setUsageScreen('Calendar');
  await account();
  const originalEvent = (await readEvents())[0].event_id;
  jest.mocked(getSessionGeneration).mockReturnValue(2);
  await account(keys.other);
  expect(await AsyncStorage.getItem(keys.queue)).toBeNull();
  for (const [, options] of mockFetch.mock.calls.slice(1)) {
    expect(options?.body).not.toContain(originalEvent);
  }
});

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

it('pairs an action result with its original session when the app backgrounds', async () => {
  setUsageScreen('BotScreen');
  await account();
  const finish = beginUsageAction('chatbot', 'send_message');
  setUsageForeground(false);
  finish(false);
  const events = (await readEvents()).filter((event: any) => event.event_name === 'send_message');
  expect(events.map((event: any) => event.action)).toEqual(['interacted', 'completed']);
  expect(events[1]).toMatchObject({
    operation_id: events[0].operation_id, session_id: events[0].session_id, outcome: 'failure',
  });
});


it('does not save an earlier sign-in for an account that had not chosen to share analytics', async () => {
  setUsageScreen('Calendar');
  recordSuccessfulSignIn(keys.account);
  await drain();
  await account();
  expect((await readEvents()).map((event: any) => event.event_name)).toEqual(['screen_view']);
});
