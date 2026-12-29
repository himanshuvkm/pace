import { useFonts } from 'expo-font';
import { Chivo_700Bold } from '@expo-google-fonts/chivo/700Bold';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { RedHatMono_600SemiBold } from '@expo-google-fonts/red-hat-mono/600SemiBold';
import { Wordmark } from '@/components/tab-header';
import { pace as palette } from '@/constants/pace';
import { DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import 'react-native-reanimated';

import { AuthProvider, useAuth } from '@/context/auth-context';
import { ModeProvider, useRunMode } from '@/context/mode-context';

function Navigation() {
  const [ready, fontError] = useFonts({ Chivo_700Bold, Outfit_400Regular, Outfit_600SemiBold, RedHatMono_600SemiBold });
  const { user, token, isLoading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading || (!ready && !fontError)) return;
    const inAuth = segments[0] === '(auth)';
    const currentAuthRoute = segments[1];
    if (!token || !user) {
      if (!inAuth || currentAuthRoute === 'onboarding') router.replace('/(auth)/login');
    } else if (!user.onboarding_completed) {
      if (!inAuth || currentAuthRoute !== 'onboarding') router.replace('/(auth)/onboarding');
    } else if (inAuth) {
      router.replace('/(tabs)');
    }
  }, [isLoading, ready, fontError, token, user, segments, router]);

  if (isLoading || (!ready && !fontError)) {
    return <View style={styles.loading}><Wordmark /></View>;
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

function AppStatusBar() {
  const segments = useSegments();
  const { dark } = useRunMode();
  return <StatusBar style={dark && segments[0] === '(tabs)' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider value={DefaultTheme}>
      <AuthProvider>
        <ModeProvider>
          <Navigation />
          <AppStatusBar />
        </ModeProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ loading: { flex: 1, backgroundColor: palette.paper, alignItems: 'center', justifyContent: 'center' } });
