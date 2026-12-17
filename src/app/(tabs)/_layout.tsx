import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { Pressable, View, type ColorValue } from 'react-native';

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

function HeaderIcon({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityLabel={label} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={name} size={24} color={colors.text} />
    </Pressable>
  );
}

/** Notes, translator and progress live in the header (top right) instead of the tab bar. */
function headerButtons() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginRight: 16 }}>
      <HeaderIcon name="document-text-outline" label="Todas as anotações" onPress={() => router.push('/notes')} />
      <HeaderIcon name="language" label="Tradutor" onPress={() => router.push('/translate')} />
      <HeaderIcon name="stats-chart" label="Progresso" onPress={() => router.push('/progress')} />
    </View>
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
          headerRight: headerButtons,
          tabBarLabel: 'Vocabulário',
          tabBarIcon: icon('book'),
        }}
      />
      <Tabs.Screen name="course" options={{ title: 'Curso', tabBarLabel: 'Curso', tabBarIcon: icon('school') }} />
      <Tabs.Screen name="loop" options={{ title: 'Loop de Escuta', tabBarLabel: 'Loop', tabBarIcon: icon('repeat') }} />
      <Tabs.Screen name="practice" options={{ title: 'Prática', tabBarLabel: 'Prática', tabBarIcon: icon('barbell') }} />
      <Tabs.Screen name="my-phrases" options={{ title: 'Minhas frases', tabBarLabel: 'Frases', tabBarIcon: icon('chatbubbles') }} />
    </Tabs>
  );
}
