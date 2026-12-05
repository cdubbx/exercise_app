import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import React, {useContext} from 'react';
import renderer, {act} from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {UserContext, UserContextProvider} from '../context/UserContext';
import {clearSession, getSessionGeneration, loadSession, storeSession, storeSessionProfile} from '../services/api';
import type {User} from '../interfaces/types';

jest.mock('react-native/Libraries/AppState/AppState', () => ({
  currentState: 'active', addEventListener: () => ({remove: jest.fn()}),
}));
jest.mock('react-native-splash-screen', () => ({hide: jest.fn()}));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const profile: User = {id: 'first', username: 'first', email: 'first@example.test'};
const request = jest.fn<typeof fetch>();
const originalFetch = global.fetch;
let tree: renderer.ReactTestRenderer | undefined;
let session: React.ContextType<typeof UserContext>;
function Probe() {
  session = useContext(UserContext);
  return null;
}

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  global.fetch = request;
  request.mockReset();
  await storeSession('access', 'refresh');
  await storeSessionProfile(profile, getSessionGeneration());
});
afterEach(() => {
  if (tree) { act(() => tree?.unmount()); tree = undefined; }
  jest.restoreAllMocks();
  jest.useRealTimers();
  global.fetch = originalFetch;
});

test('offline app reopen shows the cached account and verifies it after connectivity returns', async () => {
  request.mockRejectedValueOnce(new Error('Offline'));
  await act(async () => { tree = renderer.create(<UserContextProvider><Probe /></UserContextProvider>); });
  expect(session).toMatchObject({isReady: true, isAuthenticated: true, offline: true, user: profile});
  request.mockResolvedValueOnce({status: 200, ok: true, json: async () => profile} as Response);
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(session).toMatchObject({isAuthenticated: true, offline: false, reconnectCount: 1});
});

test('sign-out clears the profile and prevents a late retry from restoring access', async () => {
  request.mockRejectedValueOnce(new Error('Offline'));
  await act(async () => { tree = renderer.create(<UserContextProvider><Probe /></UserContextProvider>); });
  let finish!: (response: Response) => void;
  request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { jest.advanceTimersByTime(5000); });
  await act(async () => { await clearSession(); });
  await act(async () => { finish({status: 200, ok: true, json: async () => profile} as Response); });
  expect(session).toMatchObject({isAuthenticated: false, user: undefined});
  expect(await loadSession()).toEqual({hasCredentials: false, user: undefined});
});

test('reconnect with a confirmed invalid refresh token ends cached access', async () => {
  request.mockRejectedValueOnce(new Error('Offline'));
  await act(async () => { tree = renderer.create(<UserContextProvider><Probe /></UserContextProvider>); });
  request.mockResolvedValue({status: 401, ok: false, json: async () => ({})} as Response);
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(session).toMatchObject({isAuthenticated: false, user: undefined});
  expect(await loadSession()).toEqual({hasCredentials: false, user: undefined});
});
