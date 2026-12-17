import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { NotesPanel } from '@/components/DayNotes';
import { TranslatorButton } from '@/components/TranslatorButton';
import { Button, SectionLabel } from '@/components/ui';
import { WordBreakdown } from '@/components/WordBreakdown';
import { speak } from '@/lib/audio';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';

export default function PhraseFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phrases, addPhrases, updatePhrase, savePhraseNote, deletePhrase } = usePhrases();
  const existing = id ? phrases.find((p) => p.id === id) : undefined;

  const [english, setEnglish] = useState(existing?.english ?? '');
  const [phonetic, setPhonetic] = useState(existing?.phonetic ?? '');
  const [portuguese, setPortuguese] = useState(existing?.portuguese ?? '');
  // New phrase: the note waits here until "Adicionar frase". Existing phrase: it autosaves.
  const newNote = useRef('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
  const category = existing?.category ?? DEFAULT_CATEGORY;
  const [saving, setSaving] = useState(false);

  const canSave = english.trim().length > 0 && portuguese.trim().length > 0 && !saving;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    try {
      // The note of an existing phrase is saved by the notes panel itself.
      const data = { english, phonetic, portuguese, category, ...(existing ? {} : { note: newNote.current }) };
      if (existing) {
        await updatePhrase(existing.id, data);
      } else {
        const { added } = await addPhrases([data]);
        if (added === 0) {
          Alert.alert('Frase repetida', 'Essa frase em inglês já está no seu vocabulário.');
          return;
        }
      }
      router.back();
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!existing) return;
    Alert.alert('Excluir frase?', `"${existing.english}" e a sua gravação serão apagadas.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await deletePhrase(existing.id);
          router.back();
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: existing ? 'Editar frase' : 'Nova frase',
          // Same notes icon as the lesson day, but this note belongs only to the phrase.
          headerRight: () => (
            <Pressable
              onPress={() => setNotesOpen((o) => !o)}
              hitSlop={12}
              accessibilityLabel={notesOpen ? 'Fechar anotação da frase' : 'Anotação da frase'}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons
                name={notesOpen ? 'create' : 'create-outline'}
                size={24}
                color={notesOpen ? colors.accent : colors.text}
              />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.container, notesOpen && panelHeight > 0 && { paddingTop: panelHeight + spacing.md * 2 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Field label="Inglês *" value={english} onChangeText={setEnglish} placeholder="I wake up early every day" autoCapitalize="sentences" />
        {english.trim().length > 0 && (
          <Button label="Ouvir pronúncia" icon="volume-high" variant="ghost" onPress={() => speak(english)} />
        )}
        <Field label="Fonética aproximada" value={phonetic} onChangeText={setPhonetic} placeholder="Ái uéik ăp ér-li év-ri dêi" />
        <Field label="Português *" value={portuguese} onChangeText={setPortuguese} placeholder="Eu acordo cedo todos os dias" autoCapitalize="sentences" />
        <WordBreakdown english={english} portuguese={portuguese} />

        {/* Locked: moving a phrase between days would break the course progress. */}
        <View>
          <SectionLabel>Categoria</SectionLabel>
          <View style={[styles.input, styles.locked]}>
            <Text style={styles.lockedText}>{category}</Text>
            <Ionicons name="lock-closed" size={16} color={colors.textFaint} />
          </View>
        </View>

        <View style={styles.saveRow}>
          <Button
            label={existing ? 'Salvar alterações' : 'Adicionar frase'}
            icon="checkmark"
            onPress={save}
            disabled={!canSave}
            style={{ flex: 1 }}
          />
          {/* Check a translation; back returns to this form with what was typed. */}
          <TranslatorButton />
        </View>
        {existing && <Button label="Excluir frase" icon="trash" variant="danger" onPress={confirmDelete} />}
      </ScrollView>

      {/* Same floating panel as the lesson day's notes; saved separately, on the phrase. */}
      {notesOpen && (
        <>
          <View style={styles.backdrop} />
          <View style={styles.notesPanel} onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}>
            <NotesPanel
              storeKey={existing ? `phrase-${existing.id}` : 'phrase-new'}
              load={async () => (existing ? existing.note : newNote.current)}
              save={async (t) => {
                if (existing) await savePhraseNote(existing.id, t);
                else newNote.current = t;
              }}
              title="Anotação da frase"
              placeholder="Dicas, exemplos, quando usar esta frase…"
              onClose={() => setNotesOpen(false)}
              autoFocus
            />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  autoCapitalize = 'none',
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  autoCapitalize?: 'none' | 'sentences';
}) {
  return (
    <View>
      <SectionLabel>{label}</SectionLabel>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={styles.input}
        multiline
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  input: inputStyle,
  // Visual dim only: touches pass through, so the form behind still scrolls.
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    zIndex: 10,
    elevation: 10,
    pointerEvents: 'none',
  },
  notesPanel: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 11,
    elevation: 11,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  saveRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'stretch' },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: 0.7 },
  lockedText: { color: colors.text, fontSize: 16 },
});
