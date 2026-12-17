import {afterEach, expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {AccessibilityInfo, Image, Pressable, Share, Text} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DashboardWidgets, {readWidgets} from '../components/DashboardWidgets';
import ExerciseDemo from '../components/ExerciseDemo';
import Phase2Screen from '../screens/Phase2Screen';
import {ProfileStackParamList} from '../interfaces/screentypes';
import {NativeStackScreenProps} from '@react-navigation/native-stack';

const mockPage = jest.fn<(url: string) => Promise<unknown>>();
const mockPhase2Request = jest.fn<(path: string, method?: string, body?: object) => Promise<unknown>>();
jest.mock('../hooks/auth', () => ({useUserContext: () => ({user: {id: 'first'}})}));
jest.mock('../services/api', () => ({API_URL: 'https://example.com/api'}));
jest.mock('../services/phase2', () => ({
  loadPhase2Page: (url: string) => mockPage(url),
  phase2Request: (path: string, method?: string, body?: object) => mockPhase2Request(path, method, body),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual<typeof import('react-native')>('react-native').View,
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('../services/navigation', () => ({openTab: jest.fn(), openChat: jest.fn()}));

let tree: renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  act(() => tree?.unmount());
  tree = undefined;
  await AsyncStorage.clear();
  jest.restoreAllMocks();
  mockPage.mockReset();
  mockPhase2Request.mockReset();
  jest.useRealTimers();
});

function action(label: string) {
  return tree?.root.findAllByType(Pressable).find(node => (
    node.props.accessibilityLabel === label || node.findAllByType(Text).some(child => child.props.children === label)
  ));
}

test('saved shortcuts are validated and kept per user', async () => {
  expect(readWidgets('["saved", "unknown", "saved"]')).toEqual(['saved']);
  expect(readWidgets('invalid json')).toEqual(['calendar', 'saved', 'chat']);
  await AsyncStorage.setItem('home-widgets:first', JSON.stringify(['chat', 'saved']));
  await act(async () => { tree = renderer.create(<DashboardWidgets userId="first" />); });
  expect(action('Calendar')).toBeUndefined();
  await act(async () => action('Customize')?.props.onPress());
  expect(action('Move Saved workouts up')).toBeDefined();
  await act(async () => action('Move Saved workouts up')?.props.onPress());
  expect(await AsyncStorage.getItem('home-widgets:first')).toBe('["saved","chat"]');
  await act(async () => action('Hide Exercise chat')?.props.onPress());
  expect(await AsyncStorage.getItem('home-widgets:first')).toBe('["saved"]');
  await act(async () => { tree?.update(<DashboardWidgets key="second" userId="second" />); });
  expect(action('Calendar')).toBeDefined();
  expect(await AsyncStorage.getItem('home-widgets:second')).toBeNull();
});

test('exercise playback is opt-in and falls back after an image failure', async () => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await act(async () => { tree = renderer.create(<ExerciseDemo name="Curl" images={['first', 'second']} />); });
  const image = () => tree?.root.findByType(Image);
  expect(image()?.props.source.uri).toBe('first');
  act(() => jest.advanceTimersByTime(2500));
  expect(image()?.props.source.uri).toBe('first');
  expect(action('Play demo')).toBeDefined();
  act(() => action('Play demo')?.props.onPress());
  act(() => jest.advanceTimersByTime(1250));
  expect(image()?.props.source.uri).toBe('second');
  act(() => image()?.props.onError());
  expect(image()?.props.source.uri).toBe('first');
  expect(action('Play demo')).toBeUndefined();
});

test('reduced motion retains manual movement positions', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await act(async () => { tree = renderer.create(<ExerciseDemo name="Curl" images={['first', 'second']} />); });
  expect(action('Play demo')).toBeUndefined();
  act(() => action('Next position')?.props.onPress());
  expect(tree?.root.findByType(Image).props.source.uri).toBe('second');
});


async function renderSection(section: 'workouts' | 'friends' | 'trainers') {
  type Props = NativeStackScreenProps<ProfileStackParamList, 'Phase2'>;
  await act(async () => {
    tree = renderer.create(<Phase2Screen route={{key: 'phase2', name: 'Phase2', params: {section}}}
      navigation={{goBack: jest.fn()} as unknown as Props['navigation']} />);
  });
}

test('a custom workout shares a link through the native share sheet and can revoke it', async () => {
  const link = 'https://example.com/workouts/shared/link';
  mockPage.mockResolvedValue({next: null, results: [{id: 'workout', name: 'Push day'}]});
  mockPhase2Request.mockResolvedValueOnce({url: null}).mockResolvedValueOnce({url: link}).mockResolvedValueOnce(null);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({action: Share.sharedAction});
  await renderSection('workouts');
  expect(action('Create and share link')).toBeDefined();
  await act(async () => action('Create and share link')?.props.onPress());
  expect(mockPhase2Request).toHaveBeenCalledWith('workouts/workout/share/', 'POST', undefined);
  expect(share).toHaveBeenCalledWith({message: link});
  expect(action('Revoke link')).toBeDefined();
  await act(async () => action('Revoke link')?.props.onPress());
  expect(mockPhase2Request).toHaveBeenCalledWith('workouts/workout/share/', 'DELETE', undefined);
  expect(action('Create and share link')).toBeDefined();
});

test('the trainer directory opens and returns from a public trainer profile', async () => {
  mockPage.mockResolvedValue({next: null, results: [{id: 1, name: 'Strength Coach', specialty: 'Barbell', biography: 'Coaching bio'}]});
  await renderSection('trainers');
  act(() => action("View Strength Coach's profile")?.props.onPress());
  expect(tree?.root.findAllByType(Text).some(node => node.props.children === 'Coaching bio')).toBe(true);
  act(() => action('Back')?.props.onPress());
  await act(async () => {});
  expect(action("View Strength Coach's profile")).toBeDefined();
});
