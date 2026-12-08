import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chip, SectionLabel } from '@/components/ui';
import { speak } from '@/lib/audio';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';

export default function PhraseFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phrases, categories, addPhrases, updatePhrase, deletePhrase } = usePhrases();
  const existing = id ? phrases.find((p) => p.id === id) : undefined;

  const [english, setEnglish] = useState(existing?.english ?? '');
  const [phonetic, setPhonetic] = useState(existing?.phonetic ?? '');
  const [portuguese, setPortuguese] = useState(existing?.portuguese ?? '');
  const [category, setCategory] = useState(existing?.category ?? DEFAULT_CATEGORY);
  const [saving, setSaving] = useState(false);

  const canSave = english.trim().length > 0 && portuguese.trim().length > 0 && !saving;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    try {
      const data = { english, phonetic, portuguese, category };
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

        <View>
          <Field label="Categoria / bloco" value={category} onChangeText={setCategory} placeholder={DEFAULT_CATEGORY} autoCapitalize="sentences" />
          {categories.length > 0 && (
            <View style={styles.chips}>
              {categories.map((c) => (
                <Chip key={c} label={c} selected={c === category} onPress={() => setCategory(c)} />
              ))}
            </View>
          )}
        </View>

        <Text style={styles.levelHint}>
          Use a categoria &quot;Dia N&quot; (ex.: Dia 31) para a frase entrar na trilha. Outras categorias ficam em &quot;Minhas frases&quot;.
        </Text>

        <Button label={existing ? 'Salvar alterações' : 'Adicionar frase'} icon="checkmark" onPress={save} disabled={!canSave} />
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
  levelHint: { color: colors.textFaint, fontSize: 12, lineHeight: 17, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
});
