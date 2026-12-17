import React, {useEffect, useState} from 'react';
import {useIsFocused} from '@react-navigation/native';
import {AccessibilityInfo, Image, Pressable, StyleSheet, Text, View} from 'react-native';

export default function ExerciseDemo({images, name}: {images: string[]; name: string}) {
  const focused = useIsFocused();
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    let eventReceived = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      eventReceived = true;
      setReducedMotion(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (current && !eventReceived) { setReducedMotion(value); }
    }).catch(() => {});
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!focused || reducedMotion || failed) { setPlaying(false); }
    if (!focused || reducedMotion || failed || !playing) { return; }
    const timer = setInterval(() => setPosition(previous => (previous + 1) % images.length), 1250);
    return () => clearInterval(timer);
  }, [focused, reducedMotion, failed, playing, images.length]);

  if (failed) {
    return <>
      <Image source={{uri: images[0]}} accessibilityLabel={name} resizeMode="contain" style={styles.image} />
      <Text style={styles.label}>Movement demo unavailable.</Text>
    </>;
  }
  return <View>
    <Image source={{uri: images[position]}} accessibilityLabel={`${name}, position ${position + 1} of ${images.length}`}
      resizeMode="contain" style={styles.image} onError={() => setFailed(true)} />
    <View style={styles.controls}>
      {!reducedMotion && <Pressable accessibilityRole="button" onPress={() => setPlaying(previous => !previous)}>
        <Text style={styles.link}>{playing ? 'Pause demo' : 'Play demo'}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" onPress={() => {
        setPlaying(false);
        setPosition(previous => (previous + 1) % images.length);
      }}><Text style={styles.link}>Next position</Text></Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  image: {height: 220, width: '100%', borderRadius: 12, backgroundColor: '#e8e8e8'},
  controls: {flexDirection: 'row', flexWrap: 'wrap', gap: 16},
  link: {fontWeight: '600', color: '#304e86', paddingVertical: 13},
  label: {fontSize: 14, color: '#444', marginTop: 8},
});
