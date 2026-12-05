import AsyncStorage from '@react-native-async-storage/async-storage';

export function workoutCacheKey(accountId: string, collection: string) {
  return `workouts:${encodeURIComponent(accountId)}:${collection}`;
}

export async function readWorkoutCache<T>(key: string): Promise<T[] | null> {
  try {
    const stored = await AsyncStorage.getItem(key);
    const data = stored ? JSON.parse(stored) : null;
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export async function writeWorkoutCache(key: string, data: unknown[]) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(data));
  } catch {
    // A storage failure does not discard a successful network response.
  }
}
