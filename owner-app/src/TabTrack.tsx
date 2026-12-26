import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors } from './theme';

export function TabTrack({ index, count, children }: { index: number; count: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const width = useSharedValue(0);
  // Two settling speeds let the highlight stretch briefly, even when a tap reverses it.
  const lead = useDerivedValue(() => reduced ? index : withSpring(index, {
    duration: 300, dampingRatio: 0.8, overshootClamping: true
  }));
  const tail = useDerivedValue(() => reduced ? index : withSpring(index, {
    duration: 400, dampingRatio: 1, overshootClamping: true
  }));
  const motion = useAnimatedStyle(() => {
    const center = (lead.value + tail.value) / 2;
    const stretch = Math.min(0.32, Math.abs(lead.value - tail.value), 2 * center, 2 * (count - 1 - center));
    return { transform: [{ translateX: center * width.value / count }, { scaleX: 1 + Math.max(0, stretch) }] };
  });

  return (
    <View accessibilityRole="tablist" style={styles.track}
      onLayout={event => width.set(event.nativeEvent.layout.width)}>
      <Animated.View pointerEvents="none" style={[styles.indicator, { width: `${100 / count}%` }, motion]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row' },
  indicator: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 32, backgroundColor: colors.accent }
});
