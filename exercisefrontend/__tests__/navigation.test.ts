import {jest, test, expect, beforeEach} from '@jest/globals';
import {navigationRef, closeChat, openChat, openTab} from '../services/navigation';
jest.mock('@react-navigation/native', () => ({CommonActions: {navigate: (options: any) => ({type: 'NAVIGATE', payload: options})}, createNavigationContainerRef: () => ({isReady: jest.fn(), getCurrentRoute: jest.fn(), navigate: jest.fn(), dispatch: jest.fn(), getRootState: jest.fn(() => ({routes: []}))}), StackActions: {popTo: jest.fn((name, params) => ({type: 'POP_TO', payload: {name, params}}))}}));
const nav = navigationRef as unknown as {isReady: jest.Mock<any>; getCurrentRoute: jest.Mock<any>; navigate: jest.Mock; dispatch: jest.Mock; getRootState: jest.Mock<any>};
beforeEach(() => { jest.clearAllMocks(); nav.isReady.mockReturnValue(true); });
test('floating button does not open chat before navigation is ready', () => {
  nav.isReady.mockReturnValue(false); openChat(); expect(nav.navigate).not.toHaveBeenCalled();
});
test('floating button does not create a second active chat', () => {
  nav.getCurrentRoute.mockReturnValue({name: 'BotScreen'}); openChat(); expect(nav.navigate).not.toHaveBeenCalled();
});
test('floating button opens the shared root chat from a tab', () => {
  nav.getCurrentRoute.mockReturnValue({name: 'Profile'}); openChat(); expect(nav.navigate).toHaveBeenCalledWith('BotScreen');
});
test('closing chat preserves the selected tab and removes chat from the real root stack', () => {
  const {StackRouter} = jest.requireActual<typeof import('@react-navigation/routers')>('@react-navigation/routers');
  const router = StackRouter({initialRouteName: 'BottomTabs'});
  const options = {routeNames: ['BottomTabs', 'BotScreen'], routeParamList: {}, routeGetIdList: {}};
  const tabs = {key: 'existing-tabs', name: 'BottomTabs', state: {index: 2, routes: [{name: 'Home1'}, {name: 'Calendar'}, {name: 'Profile1'}]}};
  const state = router.getRehydratedState({routes: [tabs, {key: 'chat', name: 'BotScreen'}], index: 1}, options);
  closeChat();
  const result = router.getStateForAction(state, nav.dispatch.mock.calls[0][0] as any, options)!;
  expect(result.routes).toHaveLength(1);
  expect(result.routes[0].key).toBe('existing-tabs');
  expect(result.routes[0].state?.index).toBe(2);
  expect(result.routes[0].state?.routes[2].name).toBe('Profile1');
  expect(nav.navigate).not.toHaveBeenCalled();
});

test('closing a chat-only deep link creates a usable tab root', () => {
  const {StackRouter} = jest.requireActual<typeof import('@react-navigation/routers')>('@react-navigation/routers');
  const router = StackRouter({initialRouteName: 'BottomTabs'});
  const options = {routeNames: ['BottomTabs', 'BotScreen'], routeParamList: {}, routeGetIdList: {}};
  const state = router.getRehydratedState({routes: [{name: 'BotScreen'}], index: 0}, options);
  closeChat();
  const result = router.getStateForAction(state, nav.dispatch.mock.calls[0][0] as any, options)!;
  expect(result.routes.map(route => route.name)).toEqual(['BottomTabs']);
  expect(result.index).toBe(0);
});
test('closing chat does nothing until navigation is ready', () => {
  nav.isReady.mockReturnValue(false); closeChat(); expect(nav.navigate).not.toHaveBeenCalled();
});

test('tutorial navigation returns to tabs instead of leaving chat in front', () => {
  openTab('Profile1', {screen: 'Profile'});
  expect(nav.dispatch).toHaveBeenCalledWith({type: 'POP_TO', payload: {name: 'BottomTabs', params: {screen: 'Profile1', params: {screen: 'Profile', initial: false}}}});
});

test('tutorial pops a background profile stack back from Settings before focusing it', () => {
  nav.getRootState.mockReturnValue({routes: [{name: 'BottomTabs', state: {routes: [{name: 'Profile1', state: {key: 'profile-stack', routes: [{name: 'Profile'}, {name: 'Settings'}]}}]}}]});
  openTab('Profile1', {screen: 'Profile'});
  expect(nav.dispatch).toHaveBeenNthCalledWith(1, {type: 'POP_TO', payload: {name: 'Profile', params: undefined}, target: 'profile-stack'});
  expect(nav.dispatch).toHaveBeenNthCalledWith(2, {type: 'POP_TO', payload: {name: 'BottomTabs', params: {screen: 'Profile1'}}});
});

test('opening workout creation preserves a real route for Back', () => {
  const {StackRouter, CommonActions} = jest.requireActual<typeof import('@react-navigation/routers')>('@react-navigation/routers');
  const router = StackRouter({initialRouteName: 'Profile'});
  const options = {routeNames: ['Profile', 'SavedExerciseList', 'AddWorkoutScreen'], routeParamList: {}, routeGetIdList: {}};
  const state = router.getRehydratedState({routes: [{key: 'profile', name: 'Profile'}, {key: 'saved', name: 'SavedExerciseList'}], index: 1}, options);
  nav.getRootState.mockReturnValue({routes: [{name: 'BottomTabs', state: {routes: [{name: 'Profile1', state}]} }]});
  openTab('Profile1', {screen: 'AddWorkoutScreen'});
  const opened = router.getStateForAction(state, nav.dispatch.mock.calls[0][0] as any, options)!;
  expect(opened.routes.map(route => route.name)).toEqual(['Profile', 'SavedExerciseList', 'AddWorkoutScreen']);
  const closed = router.getStateForAction(opened as typeof state, CommonActions.goBack(), options)!;
  expect(closed.routes.map(route => route.name)).toEqual(['Profile', 'SavedExerciseList']);
  expect(closed.routes[1].key).toBe('saved');
});
