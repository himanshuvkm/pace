import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View, useColorScheme } from 'react-native';
import 'react-native-reanimated';

import { AuthProvider, useAuth } from '@/context/auth-context';
import { ModeProvider } from '@/context/mode-context';

function Navigation() {
  const { user, token, isLoading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading) return;
    const inAuth = segments[0] === '(auth)';
    const currentAuthRoute = segments[1];
    if (!token || !user) {
      if (!inAuth || currentAuthRoute === 'onboarding') router.replace('/(auth)/login');
    } else if (!user.onboarding_completed) {
      if (!inAuth || currentAuthRoute !== 'onboarding') router.replace('/(auth)/onboarding');
    } else if (inAuth) {
      router.replace('/(tabs)');
    }
  }, [isLoading, token, user, segments, router]);

  if (isLoading) {
    return <View style={styles.loading}><ActivityIndicator size="large" color="#10B981" /></View>;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat/[id]" options={{ presentation: 'card', headerShown: false }} />
      <Stack.Screen name="run/complete/[id]" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="routes/create" options={{ presentation: 'modal', headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <ModeProvider>
          <Navigation />
        </ModeProvider>
      </AuthProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ loading: { flex: 1, backgroundColor: '#F8F9FC', alignItems: 'center', justifyContent: 'center' } });
