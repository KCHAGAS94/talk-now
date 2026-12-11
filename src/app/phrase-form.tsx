import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { TranslatorButton } from '@/components/TranslatorButton';
import { Button, SectionLabel } from '@/components/ui';
import { speak } from '@/lib/audio';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';

export default function PhraseFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phrases, addPhrases, updatePhrase, deletePhrase } = usePhrases();
  const existing = id ? phrases.find((p) => p.id === id) : undefined;

  const [english, setEnglish] = useState(existing?.english ?? '');
  const [phonetic, setPhonetic] = useState(existing?.phonetic ?? '');
  const [portuguese, setPortuguese] = useState(existing?.portuguese ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const category = existing?.category ?? DEFAULT_CATEGORY;
  const [saving, setSaving] = useState(false);

  const canSave = english.trim().length > 0 && portuguese.trim().length > 0 && !saving;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    try {
      const data = { english, phonetic, portuguese, category, note };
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
      <Stack.Screen options={{ title: existing ? 'Editar frase' : 'Nova frase' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Field label="Inglês *" value={english} onChangeText={setEnglish} placeholder="I wake up early every day" autoCapitalize="sentences" />
        {english.trim().length > 0 && (
          <Button label="Ouvir pronúncia" icon="volume-high" variant="ghost" onPress={() => speak(english)} />
        )}
        <Field label="Fonética aproximada" value={phonetic} onChangeText={setPhonetic} placeholder="Ái uéik ăp ér-li év-ri déi" />
        <Field label="Português *" value={portuguese} onChangeText={setPortuguese} placeholder="Eu acordo cedo todos os dias" autoCapitalize="sentences" />

        {/* Locked: moving a phrase between days would break the course progress. */}
        <View>
          <SectionLabel>Categoria</SectionLabel>
          <View style={[styles.input, styles.locked]}>
            <Text style={styles.lockedText}>{category}</Text>
            <Ionicons name="lock-closed" size={16} color={colors.textFaint} />
          </View>
        </View>

        {/* Only about this phrase: the lesson day has its own, separate notes. */}
        <View>
          <SectionLabel>Anotação desta frase</SectionLabel>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Dicas, exemplos, quando usar…"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="sentences"
            multiline
            textAlignVertical="top"
            style={[styles.input, styles.note]}
          />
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
  note: { minHeight: 110, lineHeight: 22 },
  saveRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'stretch' },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: 0.7 },
  lockedText: { color: colors.text, fontSize: 16 },
});
