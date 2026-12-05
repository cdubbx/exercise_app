import React, {useState} from 'react';
import {KeyboardAvoidingView, Platform, StyleSheet, View, ViewProps, useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

// Keyboard events use window coordinates, but a page sheet has a shorter frame.
export default function SheetKeyboardAvoidingView({children, style}: ViewProps) {
  const {height: windowHeight} = useWindowDimensions();
  const {bottom} = useSafeAreaInsets();
  const [contentHeight, setContentHeight] = useState<number>();
  const topOffset = contentHeight === undefined ? 0 : Math.max(0, windowHeight - contentHeight - bottom);
  return <View style={[styles.fill, style]} onLayout={event => setContentHeight(event.nativeEvent.layout.height)}>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={topOffset}>
      {children}
    </KeyboardAvoidingView>
  </View>;
}
const styles = StyleSheet.create({fill: {flex: 1}});
