import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { PlayerProvider } from '@/contexts/PlayerContext';

export const unstable_settings = {
  anchor: '(tabs)',
};

const subscribeToPreview = () => () => {};
const getServerPreview = () => false;
function getLocalPreview() {
  return Platform.OS === 'web' && __DEV__ && process.env.EXPO_PUBLIC_MOODFLOW_LOCAL_PREVIEW === '1'
    && typeof window !== 'undefined'
    && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
    && new URLSearchParams(window.location.search).get('preview') === '1';
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const localPreview = useSyncExternalStore(subscribeToPreview, getLocalPreview, getServerPreview);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <PlayerProvider key={localPreview ? 'local-preview' : 'account'} localPreview={localPreview}>
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="auth" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        </Stack>
        <StatusBar style="auto" />
      </PlayerProvider>
    </ThemeProvider>
  );
}
