import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import React, {useEffect, useRef} from 'react';
import {
  useFloatingButtonActions,
  useFloatingButtonState,
} from '../context/FloatingButtonContext';
import {navigationRef, openChat} from '../services/navigation';
import {useUserContext} from '../hooks/auth';
import Svg, {Path} from 'react-native-svg';
import SpotifyPlayer from './SpotifyPlayer';
import {useSpotify} from '../context/NowPlayContextSpotify';

const FloatingButton = () => {
  const spotifyEnabled = useSpotify()?.enabled === true;
  const pan = useRef(new Animated.ValueXY()).current;
  const {moveToBottomRight} = useFloatingButtonActions();
  const state = useFloatingButtonState();
  const {isAuthenticated} = useUserContext();
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [routeName, setRouteName] = React.useState<string | undefined>();
  const [showActions, setShowActions] = React.useState(false);
  const [showMusic, setShowMusic] = React.useState(false);
  useEffect(() => {
    if (!spotifyEnabled) {
      setShowActions(false);
      setShowMusic(false);
    }
  }, [spotifyEnabled]);
  useEffect(() => {
    const updateRoute = () => setRouteName(navigationRef.getCurrentRoute()?.name);
    updateRoute();
    const unsubscribe = navigationRef.addListener('state', updateRoute);
    return unsubscribe;
  }, []);

  useEffect(() => {
    pan.setOffset({x: 0, y: 0});
    pan.setValue({x: 0, y: 0});
    moveToBottomRight();
    // Keep the control reachable when the app window changes size or folds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);
  const panResponder = React.useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gestureState) => Math.abs(gestureState.dx) + Math.abs(gestureState.dy) > 8,
      onPanResponderMove: Animated.event([null, {dx: pan.x, dy: pan.y}], {useNativeDriver: false}),
      onPanResponderRelease: () => {
        pan.extractOffset();
      },
    }),
  ).current;
  if (!isAuthenticated || routeName === 'BotScreen' || routeName === 'SavedExercises' || routeName === 'ExerciseCard' || routeName === 'AddWorkoutScreen') {
    return null;
  }
  return (
    <>
    <Animated.View
      style={[
        styles.floating,
        {
          left: state?.x,
          top: state?.y,
          transform: [{translateX: pan.x}, {translateY: pan.y}],
        },
      ]}
      {...panResponder.panHandlers}>
      <TouchableOpacity
        style={styles.floatingButtonContainer}
        accessibilityRole="button"
        accessibilityLabel={spotifyEnabled ? 'Open Exercise Plus actions' : 'Open Exercise Bot'}
        onPress={spotifyEnabled ? () => setShowActions(true) : openChat}>
        <Svg width={32} height={32} viewBox="0 0 98 92">
          <Path
            d="M23.1035 43.4394L30.8046 20.3359H40.7658L48.4669 43.4394L71.5704 51.1405V61.1017L48.4669 68.8029L40.7658 91.9063H30.8046L23.1035 68.8029L0 61.1017V51.1405L23.1035 43.4394Z"
            fill="#FFFFFF"
          />
          <Path
            d="M70.7012 12.2871L74.7968 0H80.7736L84.8692 12.2871L97.1563 16.3828V22.3595L84.8692 26.4552L80.7736 38.7422H74.7968L70.7012 26.4552L58.4141 22.3595V16.3828L70.7012 12.2871Z"
            fill="#FFFFFF"
          />
        </Svg>
      </TouchableOpacity>
    </Animated.View>
      <Modal visible={showActions && spotifyEnabled} transparent animationType="fade" onRequestClose={() => setShowActions(false)}>
        <View style={styles.sheetContainer}>
          <Pressable accessible={false} style={styles.scrim} onPress={() => setShowActions(false)} />
            <View style={[styles.actionSheet, {paddingBottom: 20 + insets.bottom, paddingLeft: 20 + insets.left, paddingRight: 20 + insets.right}]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Exercise Plus</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close actions" style={styles.closeButton} onPress={() => setShowActions(false)}><Text style={styles.close}>Close</Text></TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => { setShowActions(false); openChat(); }}>
              <Text style={styles.actionTitle}>Exercise Bot</Text><Text style={styles.actionDescription}>Ask questions and plan a workout</Text>
            </TouchableOpacity>
            {spotifyEnabled && <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => { setShowActions(false); setShowMusic(true); }}>
              <Text style={styles.actionTitle}>Music player</Text><Text style={styles.actionDescription}>Connect Spotify or control playback</Text>
            </TouchableOpacity>}
            </View>
        </View>
      </Modal>
      <Modal visible={showMusic && spotifyEnabled} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowMusic(false)}>
        <View style={[styles.musicSheet, {paddingTop: 12 + insets.top, paddingBottom: insets.bottom, paddingLeft: 20 + insets.left, paddingRight: 20 + insets.right}]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Music player</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close music player" style={styles.closeButton} onPress={() => setShowMusic(false)}><Text style={styles.close}>Close</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.musicContent}><SpotifyPlayer modal /></ScrollView>
        </View>
      </Modal>
    </>
  );
};

export default FloatingButton;

const styles = StyleSheet.create({
  floatingButtonContainer: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#f0f1f3ff',
    tintColor: '#cacaceff',
    padding: 5,
    backgroundColor: '#c9c9d6ff', // <-- button color
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: {width: 0, height: 4},
    elevation: 6,
  },
  floating: {
    position: 'absolute',
    zIndex: 999, // optional but helps ensure it’s on top
  },
  sheetContainer: {flex: 1, justifyContent: 'flex-end'},
  scrim: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)'},
  actionSheet: {backgroundColor: '#f2f2f2', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 20, gap: 12},
  musicSheet: {flex: 1, backgroundColor: '#f2f2f2', paddingHorizontal: 20, paddingTop: 12},
  musicContent: {paddingBottom: 20},
  sheetHeader: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12},
  sheetTitle: {fontSize: 19, fontWeight: '600', color: 'black'},
  closeButton: {minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end'},
  close: {fontSize: 15, color: '#555'},
  action: {backgroundColor: 'white', borderRadius: 14, padding: 16, gap: 5},
  actionTitle: {fontSize: 16, fontWeight: '600', color: 'black'},
  actionDescription: {fontSize: 13, color: '#555'},
});
