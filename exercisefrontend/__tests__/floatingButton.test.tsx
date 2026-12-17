import React from 'react';
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {Modal, Text, TouchableOpacity} from 'react-native';
import FloatingButton from '../components/FloatingButton';

const mockOpenChat = jest.fn();
const mockMoveToBottomRight = jest.fn();
let mockSpotifyEnabled: boolean | undefined;

jest.mock('../services/navigation', () => ({
  openChat: () => mockOpenChat(),
  navigationRef: {getCurrentRoute: () => ({name: 'Profile'}), addListener: () => () => {}},
}));
jest.mock('../hooks/auth', () => ({useUserContext: () => ({isAuthenticated: true})}));
jest.mock('../context/FloatingButtonContext', () => ({
  useFloatingButtonActions: () => ({moveToBottomRight: mockMoveToBottomRight}),
  useFloatingButtonState: () => ({x: 10, y: 10}),
}));
jest.mock('../context/NowPlayContextSpotify', () => ({useSpotify: () => ({enabled: mockSpotifyEnabled})}));
jest.mock('../components/SpotifyPlayer', () => () => null);
jest.mock('react-native-svg', () => ({__esModule: true, default: 'Svg', Path: 'Path'}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
}));

let tree: renderer.ReactTestRenderer;
const mount = () => act(() => { tree = renderer.create(<FloatingButton />); });
const press = (label: string) => act(() => {
  tree.root.findAllByType(TouchableOpacity).find(button =>
    button.props.accessibilityLabel === label ||
    button.findAllByType(Text).some(text => text.props.children === label),
  )!.props.onPress();
});
const visibleModals = () => tree.root.findAllByType(Modal).filter(modal => modal.props.visible);

beforeEach(() => { jest.clearAllMocks(); mockSpotifyEnabled = false; });
afterEach(() => { act(() => tree.unmount()); });

test.each([false, undefined])('opens chat directly when Spotify enabled is %s', enabled => {
  mockSpotifyEnabled = enabled;
  mount();
  press('Open Exercise Bot');
  expect(mockOpenChat).toHaveBeenCalledTimes(1);
  expect(visibleModals()).toHaveLength(0);
});

test('Spotify-enabled accounts can choose chat or music', () => {
  mockSpotifyEnabled = true;
  mount();
  press('Open Exercise Plus actions');
  expect(visibleModals()).toHaveLength(1);
  expect(mockOpenChat).not.toHaveBeenCalled();
  press('Exercise Bot');
  expect(mockOpenChat).toHaveBeenCalledTimes(1);
  expect(visibleModals()).toHaveLength(0);
  press('Open Exercise Plus actions');
  press('Music player');
  expect(visibleModals()).toHaveLength(1);
  press('Close music player');
  expect(visibleModals()).toHaveLength(0);
});

test('losing Spotify access dismisses the action menu and restores direct chat', () => {
  mockSpotifyEnabled = true;
  mount();
  press('Open Exercise Plus actions');
  mockSpotifyEnabled = false;
  act(() => tree.update(<FloatingButton />));
  expect(visibleModals()).toHaveLength(0);
  press('Open Exercise Bot');
  expect(mockOpenChat).toHaveBeenCalledTimes(1);
});
