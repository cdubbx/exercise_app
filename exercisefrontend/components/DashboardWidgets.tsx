import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {openChat, openTab} from '../services/navigation';

const widgets = {
  calendar: {label: 'Calendar', open: () => openTab('Calendar')},
  saved: {label: 'Saved workouts', open: () => openTab('Profile1', {screen: 'SavedExerciseList', params: {exercises: []}})},
  chat: {label: 'Exercise chat', open: openChat},
};
type Widget = keyof typeof widgets;
const defaults: Widget[] = ['calendar', 'saved', 'chat'];

export function readWidgets(value: string | null): Widget[] {
  if (value === null) { return defaults; }
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return [...new Set<Widget>(parsed.filter((item): item is Widget => defaults.includes(item)))];
    }
  } catch {
    return defaults;
  }
  return defaults;
}

export default function DashboardWidgets({userId}: {userId: string}) {
  const storageKey = `home-widgets:${userId}`;
  const [visible, setVisible] = useState<Widget[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const writePending = useRef(false);

  useEffect(() => {
    let current = true;
    setError('');
    AsyncStorage.getItem(storageKey).then(value => {
      if (current) { setVisible(readWidgets(value)); }
    }).catch(() => {
      if (current) { setError('Could not load your shortcuts.'); }
    });
    return () => { current = false; };
  }, [retry, storageKey]);

  const save = async (next: Widget[]) => {
    if (writePending.current) { return; }
    writePending.current = true;
    setSaving(true);
    setError('');
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setVisible(next);
    } catch {
      setError('Could not save your shortcuts. Try again.');
    } finally {
      writePending.current = false;
      setSaving(false);
    }
  };

  if (!visible) {
    return error ? <Pressable accessibilityRole="button" onPress={() => setRetry(previous => previous + 1)}>
      <Text style={styles.link}>{error} Retry</Text>
    </Pressable> : <ActivityIndicator accessibilityLabel="Loading shortcuts" />;
  }
  return <View style={styles.section}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.heading}>Shortcuts</Text>
      <Pressable disabled={saving} accessibilityRole="button" onPress={() => setEditing(previous => !previous)}>
        <Text style={styles.link}>{editing ? 'Done' : 'Customize'}</Text>
      </Pressable>
    </View>
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    {editing ? [...visible, ...defaults.filter(widget => !visible.includes(widget))].map(widget => {
      const {label} = widgets[widget];
      const position = visible.indexOf(widget);
      const shown = position >= 0;
      const moveUp = () => {
        const next = [...visible];
        [next[position - 1], next[position]] = [next[position], next[position - 1]];
        void save(next);
      };
      return <View style={styles.row} key={widget}>
        <Text style={styles.label}>{label}</Text>
        {position > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`Move ${label} up`} disabled={saving} onPress={moveUp}>
          <Text style={styles.link}>Move up</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`${shown ? 'Hide' : 'Show'} ${label}`} disabled={saving}
          onPress={() => void save(shown ? visible.filter(value => value !== widget) : [...visible, widget])}>
          <Text style={styles.link}>{shown ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>;
    }) : <View style={styles.shortcuts}>
      {visible.map(widget => <Pressable key={widget} accessibilityRole="button" style={styles.shortcut} onPress={widgets[widget].open}>
        <Text style={styles.label}>{widgets[widget].label}</Text>
      </Pressable>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: {marginTop: 18, padding: 12, borderRadius: 13, backgroundColor: 'white', gap: 4},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  heading: {flex: 1, fontSize: 16, fontWeight: '600', color: '#161616'},
  label: {flex: 1, color: '#161616', fontSize: 14},
  link: {paddingVertical: 13, color: '#304e86', fontWeight: '600'},
  shortcuts: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  shortcut: {padding: 10, minHeight: 44, justifyContent: 'center', borderRadius: 8, backgroundColor: '#ededed'},
});
