import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { Pressable, type ColorValue } from 'react-native';

import { AdminTitle } from '@/components/AdminUnlock';
import type { IconName } from '@/components/ui';
import { colors } from '@/lib/theme';

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  }
  return TabIcon;
}

function adminTitle() {
  return <AdminTitle title="Meu Vocabulário" />;
}

/** Progress lives in the header (top right) instead of the tab bar. */
function progressButton() {
  return (
    <Pressable
      onPress={() => router.push('/progress')}
      hitSlop={10}
      accessibilityLabel="Progresso"
      style={({ pressed }) => ({ marginRight: 16, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="stats-chart" size={24} color={colors.text} />
    </Pressable>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg, shadowColor: 'transparent', elevation: 0 },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 20 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textFaint,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Meu Vocabulário',
          // Secret tap pattern on the title opens the admin unlock.
          headerTitle: adminTitle,
          headerRight: progressButton,
          tabBarLabel: 'Vocabulário',
          tabBarIcon: icon('book'),
        }}
      />
      <Tabs.Screen name="loop" options={{ title: 'Loop de Escuta', tabBarLabel: 'Loop', tabBarIcon: icon('repeat') }} />
      <Tabs.Screen name="practice" options={{ title: 'Prática', tabBarLabel: 'Prática', tabBarIcon: icon('barbell') }} />
      <Tabs.Screen name="translator" options={{ title: 'Tradutor', tabBarLabel: 'Tradutor', tabBarIcon: icon('language') }} />
      <Tabs.Screen name="my-phrases" options={{ title: 'Minhas frases', tabBarLabel: 'Frases', tabBarIcon: icon('chatbubbles') }} />
    </Tabs>
  );
}
