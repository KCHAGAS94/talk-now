import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { configurePlaybackMode } from '@/lib/audio';
import { PhrasesProvider, usePhrases } from '@/lib/PhrasesContext';
import { colors } from '@/lib/theme';

function RootStack() {
  const { ready } = usePhrases();
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="phrase-form" options={{ presentation: 'modal', title: 'Frase' }} />
      <Stack.Screen name="import" options={{ presentation: 'modal', title: 'Importar JSON' }} />
      <Stack.Screen name="day" options={{ title: 'Lição' }} />
      <Stack.Screen name="my-phrases" options={{ title: 'Minhas frases' }} />
      <Stack.Screen
        name="lesson"
        options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    configurePlaybackMode().catch((e) => console.warn('audio mode', e));
  }, []);

  return (
    <PhrasesProvider>
      <StatusBar style="light" />
      <RootStack />
    </PhrasesProvider>
  );
}
