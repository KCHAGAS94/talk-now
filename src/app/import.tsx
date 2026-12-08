import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, SectionLabel } from '@/components/ui';
import { IMPORT_EXAMPLE, parseImport } from '@/lib/backup';
import { addPracticeDays, importNotes } from '@/lib/db';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';

export default function ImportScreen() {
  const { addPhrases, completeLessons, xp } = usePhrases();
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function runImport() {
    setError(null);
    let parsed;
    try {
      parsed = parseImport(text, category.trim() || DEFAULT_CATEGORY);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    if (parsed.items.length === 0) {
      setError('Nenhuma frase válida encontrada. Cada item precisa de "english" e "portuguese".');
      return;
    }
    setBusy(true);
    try {
      if (parsed.practiceDays.length) await addPracticeDays(parsed.practiceDays);
      if (parsed.notes.length) await importNotes(parsed.notes);
      // Restoring a backup: keep the higher XP and add the finished lessons.
      if (parsed.lessons.length || parsed.xp > xp) await completeLessons(parsed.lessons, Math.max(0, parsed.xp - xp));
      const { added, skipped } = await addPhrases(parsed.items); // also reloads practice days and lessons
      const notes = [
        `${added} frase(s) adicionada(s).`,
        skipped ? `${skipped} ignorada(s) por já existirem.` : '',
        parsed.lessons.length ? `${parsed.lessons.length} lição(ões) da trilha restaurada(s).` : '',
        parsed.notes.length ? `${parsed.notes.length} anotação(ões) restaurada(s).` : '',
        parsed.invalid ? `${parsed.invalid} item(ns) sem "english"/"portuguese".` : '',
      ].filter(Boolean);
      Alert.alert('Importação concluída', notes.join('\n'), [{ text: 'OK', onPress: () => router.back() }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.help}>
          Cole uma lista JSON de frases. Campos: <Text style={styles.code}>english</Text> e{' '}
          <Text style={styles.code}>portuguese</Text> (obrigatórios), <Text style={styles.code}>phonetic</Text> e{' '}
          <Text style={styles.code}>category</Text> (opcionais). Um arquivo de backup exportado pelo app também funciona.
        </Text>

        <View>
          <SectionLabel>JSON</SectionLabel>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            placeholder={IMPORT_EXAMPLE}
            placeholderTextColor={colors.textFaint}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            textAlignVertical="top"
            style={[inputStyle, styles.json]}
          />
        </View>

        <Button label="Usar exemplo" icon="document-text-outline" variant="ghost" onPress={() => setText(IMPORT_EXAMPLE)} />

        <View>
          <SectionLabel>Categoria padrão (para itens sem categoria)</SectionLabel>
          <TextInput
            value={category}
            onChangeText={setCategory}
            placeholder={DEFAULT_CATEGORY}
            placeholderTextColor={colors.textFaint}
            style={inputStyle}
          />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <Button label="Importar" icon="cloud-download-outline" onPress={runImport} disabled={!text.trim() || busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  code: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), color: colors.accent },
  json: { minHeight: 240, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13 },
  error: { color: colors.danger, fontSize: 14 },
});
