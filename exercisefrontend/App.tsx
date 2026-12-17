import {SafeAreaProvider, initialWindowMetrics} from 'react-native-safe-area-context';
import {ToastProvider} from './context/ToastContext';
import React, {useEffect, useState} from 'react';
import type {PropsWithChildren} from 'react';
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import {NavigationContainer, useNavigation} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Login from './screens/Login';
import {Button, even, Provider} from '@react-native-material/core';
import Register from './screens/Register';
import HomeScreen from './screens/HomeScreen';
import {getAuthToken, useAuth, useUser, useUserContext} from './hooks/auth';
import ExploreScreen from './screens/ExploreScreen';
import ProfileScreen from './screens/ProfileScreen';
import Phase2Screen from './screens/Phase2Screen';
import {phase2Enabled} from './services/phase2Enabled';
import BodyPart from './screens/BodyPart';
import ExerciseCard from './cards/ExerciseCard';
import CalendarCard from './screens/Calendar';
import PlannedWorkoutDetail from './screens/PlannedWorkoutDetail';
import EditPlannedWorkout from './screens/EditPlannedWorkout';
import SavedWorkOuts from './screens/SavedWorkOuts';
import OTPScreen from './screens/OTP';
import {
  AuthStackParamList,
  BottomTabParamList,
  CalendarParamList,
  ExploreStackParamList,
  HomeStackParamList,
  ProfileStackParamList,
  ResetPasswordList,
  RootStackParamList,
  SocialStackParamList,
} from './interfaces/screentypes';
import ResetPassword from './screens/ResetPassword';
import ResetPasswordScreen from './screens/ResetPassword';
import RequestResetPassword from './screens/RequestResetPassword';
import {ExerciseProvider} from './context/ExerciseContext';
import {UserContextProvider} from './context/UserContext';
import SavedExercise from './cards/SavedFetchedExercise';
import Settings from './screens/Settings';
import {NowPlayingProvider} from './context/NowPlayContextSpotify';
import OtherUserScreen from './screens/OtherUserScreen';
import WorkoutForm from './screens/WorkoutForm';
import PublicExercises from './components/PublicExercises';
import Entypo from 'react-native-vector-icons/Entypo';
import FontAwesome from 'react-native-vector-icons/FontAwesome';
import AntDesign from 'react-native-vector-icons/AntDesign';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {navigationRef} from './services/navigation';
import MainNavigator from './components/MainNavigator';
import UsageAnalyticsLifecycle from './components/UsageAnalyticsLifecycle';
import {setUsageScreen} from './services/usageAnalytics';
import BotScreen from './screens/BotScreen';
import SplashScreen from 'react-native-splash-screen';
import {FloatingButtonContextProvider} from './context/FloatingButtonContext';
import FloatingButton from './components/FloatingButton';
import {ChatProvider} from './context/ChatContext';
import {WalkthroughProvider} from './context/WalkthroughContext';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const ResetPasswordStack = createNativeStackNavigator<ResetPasswordList>();
const ExploreStack = createNativeStackNavigator<ExploreStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator<BottomTabParamList>();
const CalendarStack = createNativeStackNavigator<CalendarParamList>();
const SocialStack = createNativeStackNavigator<SocialStackParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

export const RootStackNavigator = () => {
  return (
    <RootStack.Navigator
      initialRouteName="BottomTabs"
      screenOptions={{headerShown: false}}>
      <RootStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <RootStack.Screen name="BottomTabs" component={TabNavigator} />
      <RootStack.Screen name="BotScreen" component={BotScreen} getId={() => 'exercise-chat'} />
      <RootStack.Screen name="ExerciseCard" component={ExerciseCard} />
    </RootStack.Navigator>
  );
};

export const AuthNavigator = () => {
  return (
    <AuthStack.Navigator
      initialRouteName="Login"
      screenOptions={{headerShown: false}}>
      <AuthStack.Screen name="Login" component={Login} />
      <AuthStack.Screen name="Register" component={Register} />
      <AuthStack.Screen name="OTP" component={OTPScreen} />
      <AuthStack.Screen
        name="RequestResetPassword"
        component={RequestResetPassword}
      />
      <AuthStack.Screen
        name="ResetPassword" // Matches linking config
        component={ResetPasswordScreen} // Pass the ResetPasswordStackNavigator here
        options={{headerShown: false}}
      />
    </AuthStack.Navigator>
  );
};

const CalendarNavigator = () => {
  return (
    <CalendarStack.Navigator
      initialRouteName="Calendar"
      screenOptions={{headerShown: false}}>
      <CalendarStack.Screen name="Calendar" component={CalendarCard} />
      <CalendarStack.Screen name="PlannedWorkoutDetail" component={PlannedWorkoutDetail} />
      <CalendarStack.Screen name="EditPlannedWorkout" component={EditPlannedWorkout} />
      <CalendarStack.Screen
        name="SavedExerciseList"
        component={SavedWorkOuts}
      />
      <CalendarStack.Screen name="SavedExercises" component={SavedExercise} />
    </CalendarStack.Navigator>
  );
};

const HomeNavigator = () => {
  return (
    <HomeStack.Navigator
      initialRouteName="BotScreen"
      screenOptions={{headerShown: false}}>
      {/* <HomeStack.Screen name="Home" component={HomeScreen} /> */}
      <HomeStack.Screen name="BodyPart" component={BodyPart} />
      <HomeStack.Screen name="ExerciseCard" component={ExerciseCard} />
      <HomeStack.Screen name="Register" component={Register} />
    </HomeStack.Navigator>
  );
};

// Public profiles and the social feed are deferred until after the core release.
const PUBLIC_PAGES_ENABLED = false;

const ExploreNavigator = () => {
  return (
    <ExploreStack.Navigator
      initialRouteName="ExplorePage"
      screenOptions={{headerShown: false}}>
      {PUBLIC_PAGES_ENABLED && <ExploreStack.Screen name="Explore" component={ExploreScreen} />}
      {PUBLIC_PAGES_ENABLED && <ExploreStack.Screen name="OtherUser" component={OtherUserScreen} />}
      <ExploreStack.Screen name="BodyPart" component={BodyPart} />
      <ExploreStack.Screen name="ExerciseCard" component={ExerciseCard} />

      {PUBLIC_PAGES_ENABLED && <ExploreStack.Screen
        name="PublicWorkoutsScreen"
        component={PublicExercises}
      />}
      <ExploreStack.Screen name="ExplorePage" component={HomeScreen} />
    </ExploreStack.Navigator>
  );
};

const SocialNavigator = () => {
  return (
    <SocialStack.Navigator
      initialRouteName="Explore"
      screenOptions={{headerShown: false}}>
      <SocialStack.Screen name="Explore" component={ExploreScreen} />
      <SocialStack.Screen name="OtherUser" component={OtherUserScreen} />
      <SocialStack.Screen name="BodyPart" component={BodyPart} />
      <SocialStack.Screen name="ExerciseCard" component={ExerciseCard} />

      <SocialStack.Screen
        name="PublicWorkoutsScreen"
        component={PublicExercises}
      />
      <SocialStack.Screen name="ExplorePage" component={HomeScreen} />
    </SocialStack.Navigator>
  );
};

const ProfileNavigator = () => {
  return (
    <ProfileStack.Navigator
      initialRouteName="Profile"
      screenOptions={{headerShown: false}}>
      <ProfileStack.Screen name="Profile" component={ProfileScreen} />
      <ProfileStack.Screen name="SavedExercises" component={SavedExercise} />
      <ProfileStack.Screen name="SavedExerciseList" component={SavedWorkOuts} />
      <ProfileStack.Screen name="Settings" component={Settings} />
      <ProfileStack.Screen name="AddWorkoutScreen" component={WorkoutForm} />
      <ProfileStack.Screen name="Login1" component={AuthNavigator} />
      {phase2Enabled && <ProfileStack.Screen name="Phase2" component={Phase2Screen} />}


    </ProfileStack.Navigator>
  );
};

export const TabNavigator = () => {
  return (
    <Tab.Navigator
      initialRouteName="Home1"
      screenOptions={{headerShown: false}}>
      <Tab.Screen
        name="Home1"
        component={ExploreNavigator}
        options={{
          tabBarIcon: ({focused}) => {
            return <Entypo name="home" size={focused ? 30 : 26} />;
          },
          tabBarLabel: 'Home',
          tabBarLabelStyle: {color: 'black'},
        }}
      />
      <Tab.Screen
        name="Calendar"
        component={CalendarNavigator}
        options={{
          tabBarIcon: ({focused}) => {
            return <Entypo name="calendar" size={focused ? 30 : 26} />;
          },
          tabBarLabel: 'Calendar',
          tabBarLabelStyle: {color: 'black'},
        }}
      />
      {/* <Tab.Screen
        name="Explore1"
        component={ExploreNavigator}
        options={{
          tabBarIcon: ({focused}) => {
            return <AntDesign name="search1" size={focused ? 30: 26} />;
          },
          tabBarLabel: 'Explore',
          tabBarLabelStyle: {color: 'black'},
        }}
      /> */}

      {PUBLIC_PAGES_ENABLED && <Tab.Screen
        name="Social1"
        component={SocialNavigator}
        options={{
          tabBarIcon: ({focused}) => {
            return <FontAwesome name="group" size={focused ? 30 : 26} />;
          },
          tabBarLabel: 'Social',
          tabBarLabelStyle: {color: 'black'},
        }}
      />}

      <Tab.Screen
        name="Profile1"
        component={ProfileNavigator}
        options={{
          tabBarIcon: ({focused}) => {
            return <AntDesign name="user" size={focused ? 30 : 26} />;
          },
          tabBarLabel: 'Profile',
          tabBarLabelStyle: {color: 'black'},
        }}
      />
    </Tab.Navigator>
  );
};
export default function App(): React.JSX.Element {
  const linking = {
    prefixes: ['exercisefrontend://'],
    config: {
      screens: {
        BottomTabs: {path: 'spotify-connect'},
        ResetPassword: {
          path: 'reset-password',
          parse: {
            token: (token: string) => token,
            email: (email: string) => email,
          },
        },
      },
    },
  };


  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <ToastProvider>
      <UserContextProvider>
       <UsageAnalyticsLifecycle>
        <NowPlayingProvider>
          <ExerciseProvider>
            <ChatProvider>
              <WalkthroughProvider>
                <FloatingButtonContextProvider>
                  <NavigationContainer
                    ref={navigationRef}
                    linking={linking}
                    onReady={() => setUsageScreen(navigationRef.getCurrentRoute()?.name)}
                    onStateChange={() => setUsageScreen(navigationRef.getCurrentRoute()?.name)}>
                    <MainNavigator />
                    <FloatingButton />
                  </NavigationContainer>
                </FloatingButtonContextProvider>
              </WalkthroughProvider>
            </ChatProvider>
          </ExerciseProvider>
        </NowPlayingProvider>
       </UsageAnalyticsLifecycle>
      </UserContextProvider>
    </ToastProvider>
    </SafeAreaProvider>
  );
}
