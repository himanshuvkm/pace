import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';

import { useAuth } from '@/context/auth-context';
import { authColors } from '@/components/auth-shell';
import { Radius } from '@/constants/theme';

WebBrowser.maybeCompleteAuthSession();

export function GoogleSignInButton() {
  const { loginWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? 'unconfigured.apps.googleusercontent.com',
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? 'unconfigured.apps.googleusercontent.com',
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? 'unconfigured.apps.googleusercontent.com',
  });

  const configuredClientId = Platform.select({
    ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    default: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });

  return (
    <View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      disabled={!request || submitting}
      onPress={() => {
        if (!configuredClientId) {
          setError('Google sign in is not configured. Add the client IDs to your environment.');
          return;
        }
        setError('');
        setSubmitting(true);
        promptAsync()
          .then(async (result) => {
            if (result.type !== 'success') return;
            const idToken = result.params.id_token;
            if (!idToken) throw new Error('Google did not return an identity token.');
            await loginWithGoogle(idToken);
          })
          .catch((error: unknown) => {
            setError(error instanceof Error ? error.message : 'Please try again.');
          })
          .finally(() => setSubmitting(false));
      }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, (!request || submitting) && styles.disabled]}
    >
      {submitting ? <ActivityIndicator color={authColors.text} /> : <Text style={styles.google}>G</Text>}
      <Text style={styles.label}>Continue with Google</Text>
    </Pressable>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: Radius.button, borderWidth: 1, borderColor: authColors.border, backgroundColor: authColors.surface, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 12, marginTop: 16 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
  google: { fontSize: 18, fontWeight: '800', color: '#4285F4' },
  label: { color: authColors.text, fontWeight: '700', fontSize: 15 },
  error: { color: '#B42318', fontSize: 13, lineHeight: 18, marginTop: 8 },
});
