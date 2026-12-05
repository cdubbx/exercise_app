import React, {useContext} from 'react';
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {WalkthroughContext, WalkthroughProvider} from '../context/WalkthroughContext';
import {WalkthroughApi} from '../interfaces/types';
import {clearTutorialCompleted, markTutorialCompleted, shouldShowTutorial} from '../utils/tutorialStorage';
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('react-native-walkthrough-tooltip', () => 'Tooltip');
const ids = ['search-bar', 'bicep-step', 'individual-bicep', 'save-button', 'plus-button', 'settings-menu', 'bot-screen-tooltip'];
let tour: WalkthroughApi;
let tree: renderer.ReactTestRenderer;
function Probe() {
  tour = useContext(WalkthroughContext)!;
  return <>{ids.map(id => tour.wrap(id, <Text key={id}>{id}</Text>, {content: id, showChildInTooltip: true}))}</>;
}
async function mount() { await act(async () => { tree = renderer.create(<WalkthroughProvider><Probe /></WalkthroughProvider>); }); }
beforeEach(async () => { jest.spyOn(console, 'log').mockImplementation(() => {}); await clearTutorialCompleted(); await markTutorialCompleted(); });
afterEach(() => { if (tree) act(() => tree.unmount()); jest.restoreAllMocks(); });
test('a completed install can explicitly replay, finish, and replay again', async () => {
  await mount(); act(() => tour.start()); expect(tour.isRunning).toBe(false);
  await act(async () => { await tour.replay(); });
  expect(tour.isRunning).toBe(true); expect(tour.activeStepId).toBe(ids[0]);
  expect(await shouldShowTutorial()).toBe(true);
  act(() => tour.next()); expect(tour.activeStepId).toBe(ids[1]);
  await act(async () => { await tour.complete!(); });
  expect(tour.isRunning).toBe(false); expect(await shouldShowTutorial()).toBe(false);
  act(() => tour.start()); expect(tour.isRunning).toBe(false);
  await act(async () => { await tour.replay(); });
  expect(tour.activeStepId).toBe(ids[0]);
});
test('late navigation registration activates once and reactivates when revisiting a step', async () => {
  await mount(); await act(async () => { await tour.replay(); });
  const navigate = jest.fn(); act(() => tour.register({id: ids[0], onActivate: navigate}, true));
  expect(navigate).toHaveBeenCalledTimes(1);
  act(() => tour.register({id: ids[0], onActivate: navigate}, true));
  expect(navigate).toHaveBeenCalledTimes(1);
  act(() => tour.next()); act(() => tour.back()); expect(navigate).toHaveBeenCalledTimes(2);
  await act(async () => { await tour.replay(); }); expect(navigate).toHaveBeenCalledTimes(3);
});
test('the complete seven-step sequence activates in order and Back returns to the prior destination', async () => {
  await mount(); const navigate = jest.fn();
  act(() => ids.forEach(id => tour.register({id, onActivate: () => navigate(id)}, true)));
  await act(async () => { await tour.replay(); });
  for (let i = 1; i < ids.length; i++) act(() => tour.next());
  expect(navigate.mock.calls.map(call => call[0])).toEqual(ids);
  act(() => tour.back()); expect(tour.activeStepId).toBe('settings-menu');
  await act(async () => { await tour.complete!(); }); expect(tour.isRunning).toBe(false);
});

test('tooltips never duplicate the target control inside the overlay', async () => {
  await mount(); await act(async () => { await tour.replay(); });
  const tooltips = tree.root.findAll(node => node.type === ('Tooltip' as any));
  expect(tooltips.length).toBeGreaterThan(0);
  expect(tooltips.every(node => node.props.showChildInTooltip === false)).toBe(true);
});
