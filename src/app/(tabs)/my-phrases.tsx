import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { PhraseCard } from '@/components/PhraseCard';
import { EmptyState } from '@/components/ui';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import { usePhraseCardAudio } from '@/lib/usePhraseCardAudio';

/** The user's own phrases: everything outside the "Dia N" course categories. Always unlocked. */
export default function MyPhrasesScreen() {
  const { progress } = usePhrases();
  const { cardProps } = usePhraseCardAudio();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={progress.ownPhrases}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }}
        renderItem={({ item }) => <PhraseCard {...cardProps(item)} />}
        ListHeaderComponent={
          <Text style={styles.hint}>
            Frases que você adiciona ficam aqui, fora da trilha. Para entrar na trilha, use a categoria &quot;Dia N&quot; (ex.: Dia 31).
          </Text>
        }
        ListEmptyComponent={
          <EmptyState icon="create-outline" title="Nenhuma frase sua ainda" text="Toque no + para adicionar uma frase ou importar uma lista em JSON." />
        }
      />

      {menuOpen && <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />}

      <View style={styles.fabArea}>
        {menuOpen && (
          <View style={styles.menu}>
            <MenuItem
              icon="create-outline"
              label="Nova frase"
              onPress={() => {
                setMenuOpen(false);
                router.push('/phrase-form');
              }}
            />
            <MenuItem
              icon="code-download-outline"
              label="Importar JSON em lote"
              onPress={() => {
                setMenuOpen(false);
                router.push('/import');
              }}
            />
          </View>
        )}
        <Pressable
          style={({ pressed }) => [styles.fab, { opacity: pressed ? 0.8 : 1 }]}
          onPress={() => setMenuOpen((o) => !o)}
          accessibilityLabel="Adicionar"
        >
          <Ionicons name={menuOpen ? 'close' : 'add'} size={30} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function MenuItem({ icon, label, onPress }: { icon: 'create-outline' | 'code-download-outline'; label: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={styles.menuLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textFaint, fontSize: 12, lineHeight: 17 },
  fabArea: { position: 'absolute', right: spacing.lg, bottom: spacing.lg, alignItems: 'flex-end', gap: spacing.md },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  menu: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xs,
    minWidth: 230,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  menuLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
});
