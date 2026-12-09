import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';
import {analyticsAppVersion, usageAnalyticsConsentKey} from './usageAnalyticsConfig';
import {API_URL, getSessionGeneration} from './api';

const SCREEN_FEATURES = {
  ExplorePage: 'dashboard',
  Home: 'dashboard',
  BodyPart: 'exercise_library',
  ExerciseCard: 'exercise_library',
  Calendar: 'calendar',
  PlannedWorkoutDetail: 'workout_plans',
  EditPlannedWorkout: 'workout_plans',
  SavedExerciseList: 'workout_logging',
  SavedExercises: 'workout_logging',
  AddWorkoutScreen: 'custom_exercises',
  BotScreen: 'chatbot',
  Profile: 'profile',
  Settings: 'settings',
  Progress: 'progress',
  Articles: 'articles',
  AppleHealth: 'apple_health',
} as const;

type Screen = keyof typeof SCREEN_FEATURES;
type Feature = typeof SCREEN_FEATURES[Screen] | 'spotify' | 'workout_creation' | 'ai_scheduling' | 'authentication' | 'app';
const OPERATIONS = {
  workout_logging: ['save_workout'],
  workout_creation: ['create_plan'],
  workout_plans: ['update_plan'],
  custom_exercises: ['create_exercise'],
  chatbot: ['send_message'],
  ai_scheduling: ['schedule_suggestion'],
  calendar: ['delete_plan'],
  exercise_library: ['search_exercises'],
  spotify: ['play', 'pause', 'next', 'previous'],
} as const;
type ActionFeature = keyof typeof OPERATIONS;
type EventName = typeof OPERATIONS[ActionFeature][number] | 'screen_view' | 'foreground_time' | 'sign_in';
type Event = {
  event_id: string;
  session_id: string;
  occurred_at: string;
  feature: Feature;
  action: 'viewed' | 'interacted' | 'completed' | 'active_time';
  event_name: EventName;
  screen?: Screen;
  duration_ms?: number;
  outcome?: 'success' | 'failure';
  operation_id?: string;
  app_version: string;
  platform: string;
};
type Account = {id: string; generation: number};
type Session = {
  id: string;
  appSince: number;
  screenSince: number;
  backgroundSince?: number;
  lastScreen?: Screen;
};

const MAX_AWAY_MS = 5 * 60_000;
const HEARTBEAT_MS = 30_000;
const QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const MAX_QUEUE = 600;
const BATCH_SIZE = 50;
const validVersion = /^[0-9]+(?:\.[0-9]+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/;

export const usageAnalyticsEnabled = validVersion.test(analyticsAppVersion)
  && analyticsAppVersion.length <= 24
  && (Platform.OS === 'ios' || Platform.OS === 'android');

function newId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, digit => {
    const random = Math.floor(Math.random() * 16);
    return (digit === 'x' ? random : (random & 3) | 8).toString(16);
  });
}

function queueKey(accountId: string) {
  return `usage-analytics-v1:${accountId}`;
}

async function readQueue(key: string) {
  const stored = await AsyncStorage.getItem(key);
  if (!stored) {
    return [];
  }
  let events: unknown;
  try {
    events = JSON.parse(stored);
  } catch {
    return [];
  }
  const cutoff = Date.now() - QUEUE_MAX_AGE_MS;
  return Array.isArray(events)
    ? (events as Event[]).filter(event => event && Date.parse(event.occurred_at) >= cutoff)
    : [];
}

let account: Account | undefined;
let pendingSignIn: Account | undefined;
let session: Session | undefined;
let screen: Screen | undefined;
let foreground = false;
let storage = Promise.resolve();
let sending = false;
let retryAfter = 0;
let backoff = 0;

function withQueue(task: () => Promise<void>) {
  storage = storage.then(task).catch(() => {
    // Storage failures cannot affect the originating user action.
  });
  return storage;
}

function activeAccount() {
  return account && account.generation === getSessionGeneration() ? account : undefined;
}

function foregroundScope() {
  const owner = activeAccount();
  return owner && session && foreground ? {owner, sessionId: session.id, screen} : undefined;
}

function record(
  feature: Feature,
  action: Event['action'],
  eventName: EventName,
  data: Pick<Event, 'duration_ms' | 'outcome' | 'operation_id'> = {},
  scope = foregroundScope(),
) {
  if (!scope || activeAccount() !== scope.owner) {
    return;
  }
  const event: Event = {
    event_id: newId(),
    session_id: scope.sessionId,
    occurred_at: new Date().toISOString(),
    feature,
    action,
    event_name: eventName,
    ...(scope.screen && feature !== 'app' ? {screen: scope.screen} : {}),
    ...data,
    app_version: analyticsAppVersion,
    platform: Platform.OS,
  };
  const key = queueKey(scope.owner.id);
  void withQueue(async () => {
    const queue = await readQueue(key);
    await AsyncStorage.setItem(key, JSON.stringify([...queue, event].slice(-MAX_QUEUE)));
  });
}

function recordDuration(now: number, since: number, feature: Feature) {
  const elapsed = Math.min(now - since, HEARTBEAT_MS);
  if (elapsed > 0) {
    record(feature, 'active_time', 'foreground_time', {duration_ms: elapsed});
  }
}

function startOrResume(now: number) {
  const previousScreen = session?.lastScreen;
  const newSession = !session || session.backgroundSince === undefined || now - session.backgroundSince > MAX_AWAY_MS;
  if (!session || newSession) {
    session = {id: newId(), appSince: now, screenSince: now};
  } else {
    session.appSince = now;
    session.screenSince = now;
    session.backgroundSince = undefined;
  }
  if (screen && (newSession || screen !== previousScreen)) {
    record(SCREEN_FEATURES[screen], 'viewed', 'screen_view');
  }
  if (pendingSignIn && pendingSignIn.id === account?.id && pendingSignIn.generation === account.generation) {
    pendingSignIn = undefined;
    record('authentication', 'completed', 'sign_in', {outcome: 'success'});
  }
}

export function setUsageAccount(id: string | undefined, isForeground: boolean) {
  if (!usageAnalyticsEnabled) {
    return;
  }
  const generation = getSessionGeneration();
  if (id === account?.id && generation === account?.generation) {
    setUsageForeground(isForeground);
    return;
  }
  const previous = account;
  account = id ? {id, generation} : undefined;
  foreground = isForeground;
  session = undefined;
  retryAfter = 0;
  backoff = 0;
  if (previous && previous.id !== id) {
    // Queued events cannot survive a sign-out on a shared device.
    void withQueue(() => AsyncStorage.removeItem(queueKey(previous.id)));
  }
  if (pendingSignIn && pendingSignIn.generation !== generation) {
    pendingSignIn = undefined;
  }
  if (account && foreground) {
    startOrResume(Date.now());
    void flushUsageEvents();
  }
}

export function setUsageForeground(next: boolean) {
  if (!activeAccount() || next === foreground) {
    return;
  }
  const now = Date.now();
  if (!next && session) {
    recordDuration(now, session.appSince, 'app');
    if (screen) {
      recordDuration(now, session.screenSince, SCREEN_FEATURES[screen]);
    }
    session.backgroundSince = now;
    session.lastScreen = screen;
  }
  foreground = next;
  if (next) {
    startOrResume(now);
    void flushUsageEvents();
  }
}

export function setUsageScreen(name: string | undefined) {
  const next = name && Object.prototype.hasOwnProperty.call(SCREEN_FEATURES, name) ? name as Screen : undefined;
  if (next === screen) {
    return;
  }
  const now = Date.now();
  if (session && foreground && screen) {
    recordDuration(now, session.screenSince, SCREEN_FEATURES[screen]);
  }
  screen = next;
  if (session && foreground) {
    session.screenSince = now;
    if (screen) {
      record(SCREEN_FEATURES[screen], 'viewed', 'screen_view');
    }
  }
}

export function recordSuccessfulSignIn(id?: string) {
  if (!usageAnalyticsEnabled || !id) {
    return;
  }
  const generation = getSessionGeneration();
  if (account?.id === id && account.generation === generation && session && foreground) {
    record('authentication', 'completed', 'sign_in', {outcome: 'success'});
    return;
  }
  void AsyncStorage.getItem(usageAnalyticsConsentKey(id)).then(value => {
    if (value === 'yes' && generation === getSessionGeneration()) {
      if (account?.id === id && account.generation === generation && session && foreground) {
        record('authentication', 'completed', 'sign_in', {outcome: 'success'});
      } else {
        pendingSignIn = {id, generation};
      }
    }
  }).catch(() => {});
}

export function beginUsageAction<F extends ActionFeature>(feature: F, name: typeof OPERATIONS[F][number]) {
  const scope = foregroundScope();
  if (!scope) {
    return (_success: boolean) => undefined;
  }
  const operationId = newId();
  record(feature, 'interacted', name, {operation_id: operationId}, scope);
  return (success: boolean) => {
    record(feature, 'completed', name, {operation_id: operationId, outcome: success ? 'success' : 'failure'}, scope);
  };
}

export async function withUsageAction<F extends ActionFeature, T>(feature: F, name: typeof OPERATIONS[F][number], work: () => Promise<T>) {
  const finish = beginUsageAction(feature, name);
  try {
    const result = await work();
    finish(true);
    return result;
  } catch (error) {
    finish(false);
    throw error;
  }
}

export function usageHeartbeat() {
  if (activeAccount() && foreground && session) {
    const now = Date.now();
    recordDuration(now, session.appSince, 'app');
    if (screen) {
      recordDuration(now, session.screenSince, SCREEN_FEATURES[screen]);
    }
    session.appSince = now;
    session.screenSince = now;
    void flushUsageEvents();
  }
}

async function analyticsToken(owner: Account) {
  const [[, token], [, profile]] = await AsyncStorage.multiGet(['access', 'session-profile']);
  if (!token || !profile || activeAccount() !== owner || JSON.parse(profile).id !== owner.id) {
    return null;
  }
  return token;
}

async function sendBatch(token: string, events: Event[]) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetch(`${API_URL}/analytics/events/batch/`, {
      method: 'POST',
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({events}),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function flushUsageEvents() {
  const owner = activeAccount();
  if (!owner || !foreground || sending || Date.now() < retryAfter) {
    return;
  }
  sending = true;
  const key = queueKey(owner.id);
  try {
    await storage;
    const batch = (await readQueue(key)).slice(0, BATCH_SIZE);
    if (!batch.length) {
      return;
    }
    const token = await analyticsToken(owner);
    if (!token || activeAccount() !== owner) {
      return;
    }
    const response = await sendBatch(token, batch);
    if (!response.ok) {
      throw new Error('Analytics batch was not acknowledged.');
    }
    const {results} = await response.json();
    const receipts = new Set<number>();
    if (Array.isArray(results)) {
      for (const result of results) {
        if (result && Number.isInteger(result.index) && result.index >= 0 && result.index < batch.length
            && ['accepted', 'duplicate', 'rejected'].includes(result.status)) {
          receipts.add(result.index);
        }
      }
    }
    if (receipts.size !== batch.length) {
      throw new Error('Incomplete analytics receipts.');
    }
    const done = new Set(batch.map(event => event.event_id));
    await withQueue(async () => {
      const remaining = (await readQueue(key)).filter(event => !done.has(event.event_id));
      if (remaining.length) {
        await AsyncStorage.setItem(key, JSON.stringify(remaining));
      } else {
        await AsyncStorage.removeItem(key);
      }
    });
    backoff = 0;
    retryAfter = 0;
  } catch {
    if (activeAccount() === owner) {
      backoff = Math.min(backoff ? backoff * 2 : 15_000, 5 * 60_000);
      retryAfter = Date.now() + backoff;
    }
  } finally {
    sending = false;
  }
}
