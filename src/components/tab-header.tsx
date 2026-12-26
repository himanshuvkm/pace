import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRunMode } from '@/context/mode-context';
import { pace, type, space } from '@/constants/pace';

export function Wordmark({ inverse = false }) {
  const color = inverse ? '#fff' : pace.accent;
  return (
    <Animated.View
      entering={FadeInRight.duration(350)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      {[16, 26].map((height) => (
        <View
          key={height}
          style={{ height, width: 7, backgroundColor: color, transform: [{ skewX: '-22deg' }] }}
        />
      ))}
      <Text
        style={{
          color,
          fontSize: 32,
          fontWeight: '900',
          fontStyle: 'italic',
          letterSpacing: -2,
          marginLeft: 4,
        }}
      >
        PACE
      </Text>
    </Animated.View>
  );
}

export function Masthead() {
  return (
    <View
      style={{
        aspectRatio: 1.55,
        borderRadius: 24,
        overflow: 'hidden',
        marginBottom: 22,
        justifyContent: 'flex-end',
        padding: 18,
      }}
    >
      <Image style={StyleSheet.absoluteFill} source={require('../../assets/images/pace/dawn.jpg')} />
      <LinearGradient style={StyleSheet.absoluteFill} colors={['transparent', '#10191099']} />
      <Wordmark inverse />
    </View>
  );
}

export function TabHeader({ title, children }: { title: string; children?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  const { colors } = useRunMode();
  return (
    <View
      style={{
        paddingTop: top + 12,
        paddingHorizontal: space.page,
        paddingBottom: 14,
        gap: 14,
        backgroundColor: colors.paper,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: type.display, fontSize: 34, letterSpacing: -1, color: colors.ink }}
        >
          {title}
        </Text>
        <Text
          style={{
            fontSize: 18,
            fontStyle: 'italic',
            fontWeight: '900',
            letterSpacing: -1,
            color: colors.accent,
          }}
        >
          PACE
        </Text>
      </View>
      {children}
    </View>
  );
}
