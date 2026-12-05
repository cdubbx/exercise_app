import {CommonActions, createNavigationContainerRef, StackActions} from '@react-navigation/native';
import {RootStackParamList} from '../interfaces/screentypes';
export const navigationRef = createNavigationContainerRef<RootStackParamList>();
export function openChat() {
  if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'BotScreen') navigationRef.navigate('BotScreen');
}

export function closeChat() {
  if (navigationRef.isReady()) navigationRef.dispatch(StackActions.popTo('BottomTabs'));
}

export function openTab(tab: 'Home1' | 'Calendar' | 'Profile1', params?: {screen?: string; params?: object}) {
  if (!navigationRef.isReady()) return;
  const tabs = navigationRef.getRootState()?.routes.find(route => route.name === 'BottomTabs')?.state;
  const stack = tabs?.routes.find(route => route.name === tab)?.state;
  // React Navigation 7 does not automatically pop an existing nested stack.
  if (params?.screen && stack?.key) {
    const existing = stack.routes.some(route => route.name === params.screen);
    const action = existing ? StackActions.popTo(params.screen, params.params)
      : CommonActions.navigate({name: params.screen, params: params.params});
    navigationRef.dispatch({...action, target: stack.key});
  }
  navigationRef.dispatch(StackActions.popTo('BottomTabs', {screen: tab, ...(stack ? {} : {params: params ? {...params, initial: false} : undefined})}));
}
