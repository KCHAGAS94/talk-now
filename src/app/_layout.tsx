import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';

import { configurePlaybackMode, isBackgroundLoopActive, stopAll } from '@/lib/audio';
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
      <Stack.Screen name="progress" options={{ title: 'Progresso' }} />
      <Stack.Screen name="translate" options={{ title: 'Tradutor' }} />
      <Stack.Screen name="notes" options={{ title: 'Anotações' }} />
      <Stack.Screen name="course-lesson" options={{ title: 'Aula' }} />
      <Stack.Screen name="course-practice" options={{ title: 'Praticar' }} />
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
    // Battery: nothing keeps playing once the app leaves the screen, except the Loop
    // while its play is on (it keeps talking with the screen locked).
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && !isBackgroundLoopActive()) stopAll();
    });
    return () => sub.remove();
  }, []);

  return (
    <PhrasesProvider>
      <StatusBar style="light" />
      <RootStack />
    </PhrasesProvider>
  );
}
