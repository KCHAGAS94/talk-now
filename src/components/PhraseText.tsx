import { StyleSheet, Text, View } from 'react-native';

import { phoneticParts } from '@/lib/phonetics';
import { colors } from '@/lib/theme';

type Props = {
  english: string;
  phonetic?: string;
  portuguese?: string;
  size?: 'md' | 'xl';
  hideEnglish?: boolean;
};

/** Phonetic → English → Portuguese, in that order of emphasis. */
export function PhraseText({ english, phonetic, portuguese, size = 'md', hideEnglish }: Props) {
  const xl = size === 'xl';
  return (
    <View style={{ gap: xl ? 14 : 4, alignItems: xl ? 'center' : 'flex-start' }}>
      {!!phonetic && !hideEnglish && (
        <Text style={[styles.phonetic, xl && styles.phoneticXl, xl && styles.center]}>{phoneticParts(phonetic, english)}</Text>
      )}
      {!hideEnglish && <Text style={[styles.english, xl && styles.englishXl, xl && styles.center]}>{english}</Text>}
      {!!portuguese && <Text style={[styles.portuguese, xl && styles.portugueseXl, xl && styles.center]}>{portuguese}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  phonetic: { color: colors.accent, fontStyle: 'italic', fontSize: 15 },
  phoneticXl: { fontSize: 22 },
  english: { color: colors.text, fontSize: 20, fontWeight: '800' },
  englishXl: { fontSize: 36, lineHeight: 44 },
  portuguese: { color: colors.textMuted, fontSize: 15 },
  portugueseXl: { fontSize: 20 },
});
