import React from 'react';
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {Alert, Linking, StyleSheet, Text, TouchableOpacity} from 'react-native';
import Settings from '../screens/Settings';
import {UsageAnalyticsPreference} from '../context/UsageAnalyticsPreference';
import {openTab} from '../services/navigation';
const mockReplay = jest.fn<() => Promise<void>>();
jest.mock('../services/api', () => ({API_URL: 'https://exercise.example/api'}));
jest.mock('../hooks/auth', () => ({useLogout: () => ({logout: jest.fn()}), useDeleteProfile: () => ({deleteProfile: jest.fn()})}));
jest.mock('../components/SpotifyPlayer', () => () => null);
jest.mock('../context/NowPlayContextSpotify', () => ({useSpotify: () => ({enabled: false})}));
jest.mock('../services/navigation', () => ({openTab: jest.fn()}));
jest.mock('../utils/TutorialSystemService', () => ({useWalkThrough: () => ({replay: mockReplay})}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/AntDesign', () => 'Icon');
let tree: renderer.ReactTestRenderer;
beforeEach(() => { jest.clearAllMocks(); mockReplay.mockResolvedValue(undefined); jest.spyOn(Alert, 'alert').mockImplementation(() => {}); act(() => { tree = renderer.create(<Settings navigation={{goBack: jest.fn()} as any} />); }); });
afterEach(() => { act(() => tree.unmount()); jest.restoreAllMocks(); });
test('privacy and support links open the public backend pages', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  for (const [label, url] of [['Privacy policy', 'https://exercise.example/privacy/'], ['Help and support', 'https://exercise.example/support/']]) {
    const button = tree.root.findAllByType(TouchableOpacity).find(node => node.findAllByType(Text).some(text => text.props.children === label))!;
    await act(async () => { await button.props.onPress(); });
    expect(open).toHaveBeenLastCalledWith(url);
  }
});

test('Replay Tutorial restarts the provider before returning Home', async () => {
  const replay = tree.root.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Replay Tutorial')!;
  await act(async () => { await replay.props.onPress(); });
  expect(mockReplay).toHaveBeenCalledTimes(1);
  expect(openTab).toHaveBeenCalledWith('Home1', {screen: 'ExplorePage'});
});
test('a replay storage failure reports the problem without leaving Settings', async () => {
  mockReplay.mockRejectedValueOnce(new Error('Storage unavailable'));
  const replay = tree.root.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Replay Tutorial')!;
  await act(async () => { await replay.props.onPress(); });
  expect(openTab).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith('Could not restart tutorial', 'Please try again.');
});

test('usage analytics shows a visible opt-in control and the saved sharing state', () => {
  const setEnabled = jest.fn();
  const showPreference = (enabled: boolean, saving = false) => {
    act(() => {
      tree.update(
        <UsageAnalyticsPreference.Provider value={{enabled, saving, setEnabled}}>
          <Settings navigation={{goBack: jest.fn()} as any} />
        </UsageAnalyticsPreference.Provider>,
      );
    });
  };
  const hasText = (label: string) =>
    tree.root.findAllByType(Text).some(text => text.props.children === label);

  const toggle = () => tree.root.findAllByType(TouchableOpacity).find(
    node => node.props.accessibilityRole === 'switch',
  )!;

  showPreference(false);
  expect(toggle().props.accessibilityState.checked).toBe(false);
  expect(StyleSheet.flatten(toggle().props.style)).toMatchObject({
    backgroundColor: 'white',
    paddingHorizontal: 20,
  });
  expect(hasText('Sharing off')).toBe(true);
  expect(setEnabled).not.toHaveBeenCalled();

  act(() => toggle().props.onPress());
  expect(setEnabled).toHaveBeenLastCalledWith(true);

  showPreference(false, true);
  expect(toggle().props.disabled).toBe(true);
  expect(hasText('Saving preference…')).toBe(true);

  showPreference(true);
  expect(toggle().props.accessibilityState.checked).toBe(true);
  expect(hasText('Sharing on')).toBe(true);
  act(() => toggle().props.onPress());
  expect(setEnabled).toHaveBeenLastCalledWith(false);
});
