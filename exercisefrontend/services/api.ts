import AsyncStorage from '@react-native-async-storage/async-storage';
import {API_BASE_URL} from '@env';
import type {User} from '../interfaces/types';
import {startAuthTiming} from './authTiming';

// Set API_BASE_URL in .env for a simulator/device or deployed backend.
export const API_URL = (API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');
export async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {...options, signal: controller.signal});
    if (response.status >= 500) { reportConnectionFailure(); }
    return response;
  }
  catch (error: any) { reportConnectionFailure(); throw new Error(error.name === 'AbortError' ? 'The server took too long to respond. Please try again.' : error.message); }
  finally { clearTimeout(timer); }
}

const profileKey = 'session-profile';
let sessionGeneration = 0;
export const getSessionGeneration = () => sessionGeneration;
const connectionListeners = new Set<() => void>();
export function onConnectionFailure(listener: () => void) {
  connectionListeners.add(listener);
  return () => { connectionListeners.delete(listener); };
}
function reportConnectionFailure() {
  connectionListeners.forEach(listener => listener());
}

export async function storeSession(access: string, refresh: string) {
  sessionGeneration++;
  await AsyncStorage.multiSet([['access', access], ['refresh', refresh], [profileKey, '']]);
}

export async function clearSession() {
  sessionGeneration++;
  await AsyncStorage.multiRemove(['access', 'refresh', profileKey]);
  expiryListeners.forEach(listener => listener());
}

export async function loadSession() {
  const [access, refresh, profile] = await AsyncStorage.multiGet(['access', 'refresh', profileKey]);
  let user: User | undefined;
  if ((access[1] || refresh[1]) && profile[1]) {
    try { user = JSON.parse(profile[1]); } catch { /* Fetch a fresh profile. */ }
  }
  return {hasCredentials: !!(access[1] || refresh[1]), user: user?.id ? user : undefined};
}

export async function storeSessionProfile(user: User, generation: number) {
  if (generation === sessionGeneration && user.id) {
    await AsyncStorage.setItem(profileKey, JSON.stringify(user));
  }
}

const expiryListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void) {
  expiryListeners.add(listener);
  return () => { expiryListeners.delete(listener); };
}
let refreshInFlight: {refresh: string; promise: Promise<string | null>} | null = null;

export async function getAuthToken(): Promise<string | null> {
  const access = await AsyncStorage.getItem('access');
  return access || refreshAccessToken();
}

export async function refreshAccessToken(): Promise<string | null> {
  const generation = sessionGeneration;
  const refresh = await AsyncStorage.getItem('refresh');
  if (!refresh || generation !== sessionGeneration) return null;
  if (refreshInFlight?.refresh === refresh) return refreshInFlight.promise;
  const operation = (async () => {
    const timing = startAuthTiming('token refresh');
    const response = await fetchWithTimeout(`${API_URL}/token/refresh/`, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({refresh}),
    });
    timing('server responded');
    // A pending refresh must not restore or clear a different account's session.
    if (await AsyncStorage.getItem('refresh') !== refresh || generation !== sessionGeneration) return null;
    if (response.status === 401) {
      await clearSession();
      return null;
    }
    if (!response.ok) {
      throw new Error('Could not verify your session. Please try again.');
    }
    const data = await response.json();
    if (await AsyncStorage.getItem('refresh') !== refresh || generation !== sessionGeneration) return null;
    if (typeof data.access !== 'string' || !data.access) {
      throw new Error('Could not verify your session. Please try again.');
    }
    const tokens: [string, string][] = [['access', data.access]];
    if (typeof data.refresh === 'string' && data.refresh) { tokens.push(['refresh', data.refresh]); }
    await AsyncStorage.multiSet(tokens);
    timing('credentials stored');
    return data.access as string;
  })();
  const entry = {refresh, promise: operation};
  refreshInFlight = entry;
  try { return await operation; }
  finally { if (refreshInFlight === entry) refreshInFlight = null; }
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  // Cursor links must stay on the configured API; never send tokens to arbitrary URLs.
  if (!(url === API_URL || url.startsWith(`${API_URL}/`))) throw new Error('Invalid API address.');
  const generation = sessionGeneration;
  const [[, access], [, refresh]] = await AsyncStorage.multiGet(['access', 'refresh']);
  const token = access || (refresh ? await refreshAccessToken() : null);
  const session = access ? refresh : await AsyncStorage.getItem('refresh');
  if (generation !== sessionGeneration) throw new Error('Your account changed. Please try again.');
  const headers = {...options.headers, ...(token ? {Authorization: `Bearer ${token}`} : {})};
  const response = await fetchWithTimeout(url, {...options, headers});
  if (generation !== sessionGeneration || await AsyncStorage.getItem('refresh') !== session) {
    throw new Error('Your account changed. Please try again.');
  }
  if (response.status !== 401 || !token) return response;
  const latest = await AsyncStorage.getItem('access');
  const refreshed = latest && latest !== token ? latest : await refreshAccessToken();
  if (!refreshed) {
    if (!session && generation === sessionGeneration) { await clearSession(); }
    return response;
  }
  if (generation !== sessionGeneration) throw new Error('Your account changed. Please try again.');
  const retry = await fetchWithTimeout(url, {...options, headers: {...headers, Authorization: `Bearer ${refreshed}`}});
  if (generation !== sessionGeneration) throw new Error('Your account changed. Please try again.');
  if (retry.status === 401) await clearSession();
  return retry;
}

export async function readResponse(response: Response): Promise<any> {
  if (response.status === 204) return null;
  let data: any;
  try { data = await response.json(); }
  catch { throw new Error(response.status === 404 ? 'This feature is not available on this server yet.' : 'The server returned an unexpected response. Please try again.'); }
  if (!response.ok) {
    const detail = data.error || data.detail || data;
    throw new Error(typeof detail === 'string' ? detail : Object.entries(detail).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).join('\n'));
  }
  return data;
}
