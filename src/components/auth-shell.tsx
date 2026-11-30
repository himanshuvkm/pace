import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const authColors = {
  accent: '#6D5CE7',
  background: '#F8F9FC',
  surface: '#FFFFFF',
  text: '#18181B',
  muted: '#71717A',
  border: '#E4E4E7',
  danger: '#B42318',
};

export function AuthShell({ children, eyebrow = 'PACE' }: PropsWithChildren<{ eyebrow?: string }>) {
  return (
    <SafeAreaView style={styles.fill} edges={['top']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: authColors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  content: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  eyebrow: { color: authColors.accent, fontSize: 13, fontWeight: '800', letterSpacing: 3, marginBottom: 28 },
});
