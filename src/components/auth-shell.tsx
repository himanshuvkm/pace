import { pace as palette } from '@/constants/pace';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Masthead } from './tab-header';

export const authColors = {
  accent: palette.blue,
  background: palette.paper,
  surface: '#FFFFFF',
  text: palette.ink,
  muted: palette.muted,
  border: palette.line,
  danger: '#B42318',
};

export function AuthShell({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.fill} edges={['top']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>
            <Masthead />
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: authColors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  content: { width: '100%', maxWidth: 460, alignSelf: 'center' },
});
