import {SafeAreaView} from 'react-native-safe-area-context';
import SpotifyPlayer from '../components/SpotifyPlayer';
import {useSpotify} from '../context/NowPlayContextSpotify';
import {useUsageAnalyticsPreference} from '../context/UsageAnalyticsPreference';
import {openTab} from '../services/navigation';
import {
  StyleSheet,
  Pressable,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  Alert,
  Linking,
} from 'react-native';
import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useWalkThrough} from '../utils/TutorialSystemService';
import Svg, {Circle, Path} from 'react-native-svg';
import AntDesign from 'react-native-vector-icons/AntDesign';

import {HStack, Stack} from '@react-native-material/core';
import {
  useDeleteProfile,
  useLogout,
} from '../hooks/auth';
import {NavigationProp} from '@react-navigation/native';
import {ProfileStackParamList} from '../interfaces/screentypes';
import {API_URL} from '../services/api';

interface SettingsProp {
  navigation: NavigationProp<ProfileStackParamList, 'Settings'>;
}
const Settings: React.FC<SettingsProp> = ({navigation}) => {
  const spotifyEnabled = useSpotify()?.enabled === true;
  const analytics = useUsageAnalyticsPreference();
  const analyticsStatus = analytics?.enabled ? 'Sharing on' : 'Sharing off';
  const {logout} = useLogout();
  const {deleteProfile} = useDeleteProfile();
  const tour = useWalkThrough();
  const replayTutorial = async () => {
    try {
      await tour.replay();
      openTab('Home1', {screen: 'ExplorePage'});
    } catch {
      Alert.alert('Could not restart tutorial', 'Please try again.');
    }
  };

  const openHelpPage = async (page: 'privacy' | 'support') => {
    try { await Linking.openURL(`${API_URL.replace(/\/api$/, '')}/${page}/`); }
    catch { Alert.alert('Could not open page', 'Please try again when you have an internet connection.'); }
  };
  const handleLogout = async () => {
    await logout();

    // if(isLoggedOut && !isAuthenticated)  navigation.reset({
    //   index: 0,
    //   routes: [{ name: 'Login1' }],
    // });;
  };

  return (
    <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.container}>
      <HStack style={styles.settingsHeaderStack}>
        <TouchableOpacity
          onPress={() => {
            navigation.goBack();
          }}>
          <Ionicons
            style={{alignSelf: 'flex-start'}}
            name="arrow-back-circle"
            size={26}
          />
        </TouchableOpacity>
      </HStack>
      <Text style={styles.settingsHeader}>Settings</Text>

      {spotifyEnabled && <View style={{width: '100%', paddingHorizontal: 20, marginBottom: 16}}><SpotifyPlayer settings /></View>}
      <Stack style={styles.toggleVStack}>
        {analytics && <View style={styles.analyticsSetting}>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Share usage analytics"
            accessibilityHint="Share which features you use and for how long. Usage is linked to your account."
            accessibilityState={{checked: analytics.enabled, disabled: analytics.saving, busy: analytics.saving}}
            disabled={analytics.saving}
            onPress={() => analytics.setEnabled(!analytics.enabled)}
            style={({pressed}) => [styles.analyticsTitle, pressed && styles.analyticsPressed]}>
            <View style={styles.analyticsLabels}>
              <Text style={styles.analyticsHeading}>Usage analytics</Text>
              <Text style={styles.analyticsStatus} accessibilityLiveRegion="polite">
                {analytics.saving ? 'Saving preference…' : analyticsStatus}
              </Text>
            </View>
            <View
              style={[styles.analyticsTrack, analytics.enabled && styles.analyticsTrackOn]}
              importantForAccessibility="no-hide-descendants">
              <View style={styles.analyticsThumb} />
            </View>
          </Pressable>
          <Text style={styles.analyticsDetail}>
            Optional. Share which features you use and for how long. Usage is linked to your account.
          </Text>
        </View>}
        <TouchableOpacity accessibilityRole="link" onPress={() => { void openHelpPage('privacy'); }}>
          <HStack style={styles.toggleStack}><Text>Privacy policy</Text><Ionicons name="open-outline" size={24} /></HStack>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="link" onPress={() => { void openHelpPage('support'); }}>
          <HStack style={styles.toggleStack}><Text>Help and support</Text><Ionicons name="open-outline" size={24} /></HStack>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Replay Tutorial" onPress={replayTutorial}>
          <HStack style={styles.toggleStack}><Text style={{color: '#111'}}>Replay Tutorial</Text><Svg width={26} height={26} viewBox="0 0 24 24" accessible={false}><Circle cx={12} cy={12} r={9} fill="none" stroke="#111" strokeWidth={1.8} /><Path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.6-2.5 2-2.5 3.5M12 16v.1" fill="none" stroke="#111" strokeWidth={1.8} strokeLinecap="round" /></Svg></HStack>
        </TouchableOpacity>
        <HStack style={styles.toggleStack}>
          <Text>Logout</Text>
          <TouchableOpacity
            onPress={() => {
              handleLogout();
            }}>
            <MaterialCommunityIcons name="logout" size={26} />
          </TouchableOpacity>
        </HStack>

        <HStack style={styles.toggleStack}>
          <Text>Delete Profile</Text>
          <TouchableOpacity
            onPress={() => {
              Alert.alert(
                'Delete Account',
                'Are you sure you want to delete your account? This action cannot be undone.',
                [
                  {
                    text: 'Cancel',
                    style: 'cancel',
                  },
                  {
                    text: 'Delete',
                    onPress: async () => {
                      if (!(await deleteProfile())) Alert.alert('Could not delete account', 'Please try again.');
                    },
                    style: 'destructive',
                  },
                ],
              );
            }}>
            <AntDesign name="deleteuser" size={30} />
          </TouchableOpacity>
        </HStack>
      </Stack>
      {/* <TouchableOpacity
        onPress={() => {
          navigation.navigate('AddWorkoutScreen');
        }}>
        <Text>Upload a work</TouchableOpacity>out</Text>
      </TouchableOpacity> */}
    </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#f2f2f2'},
  container: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 100,
  },
  spotifyButton: {
    backgroundColor: 'black',
    borderRadius: 10,
    padding: 10,
    width: '50%',
    gap: 10,
    marginTop: 50,
  },
  textListen: {
    color: 'green',
    fontSize: 30,
  },
  spotifyText: {
    color: 'white',
    fontSize: 30,
  },
  toggleStack: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: 'white',
    width: '100%',
    justifyContent: 'space-between',
  },
  analyticsSetting: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginHorizontal: 20,
    padding: 16,
    gap: 10,
  },
  analyticsTitle: {flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48},
  analyticsPressed: {opacity: 0.75},
  analyticsTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 4,
    justifyContent: 'center',
    backgroundColor: '#6B7280',
  },
  analyticsTrackOn: {alignItems: 'flex-end', backgroundColor: '#117448'},
  analyticsThumb: {width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF'},
  analyticsLabels: {flex: 1, gap: 4},
  analyticsHeading: {color: '#111827', fontSize: 16, fontWeight: '600'},
  analyticsStatus: {color: '#374151', fontWeight: '500'},
  analyticsDetail: {color: '#4B5563', lineHeight: 20},
  toggleVStack: {
    gap: 10,
    width: '100%',
  },

  settingsHeader: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginLeft: -10,
    marginBottom: 20,
    // alignSelf:'center'
    // textAlign:'center',
  },
  settingsHeaderStack: {
    width: '100%',
    marginLeft: 20,
  },
});

export default Settings;
