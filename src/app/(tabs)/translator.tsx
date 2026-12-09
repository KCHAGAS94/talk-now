import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { downloadModels, isTranslatorAvailable, modelsReady, translate, type Lang } from 'offline-translator';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { NativeButton } from '@/components/NativeButton';
import { Button, Card, EmptyState, IconButton, Segmented } from '@/components/ui';
import { speak, stopAll } from '@/lib/audio';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';
import { useDictation } from '@/lib/useDictation';

type Mode = 'translate' | 'conversation';
const NAME: Record<Lang, string> = { pt: 'Português', en: 'Inglês' };
const FLAG: Record<Lang, string> = { pt: '🇧🇷', en: '🇺🇸' };
const other = (l: Lang): Lang => (l === 'pt' ? 'en' : 'pt');

export default function TranslatorScreen() {
  const [mode, setMode] = useState<Mode>('translate');
  const [ready, setReady] = useState<boolean | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!isTranslatorAvailable) return;
    modelsReady()
      .then(setReady)
      .catch(() => setReady(false));
  }, []);

  // Battery: stop any speech when leaving the tab.
  useFocusEffect(useCallback(() => () => void stopAll(), []));

  if (!isTranslatorAvailable) {
    return <EmptyState icon="language" title="Tradutor indisponível" text="A tradução offline funciona só no app Android gerado pelo build-apk." />;
  }

  const download = async () => {
    setDownloading(true);
    try {
      await downloadModels();
      setReady(true);
    } catch (e) {
      Alert.alert('Não foi possível baixar', `Verifique a internet e tente de novo.\n\n${(e as Error).message}`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.modeBar}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'translate', label: 'Traduzir' },
            { value: 'conversation', label: 'Conversa' },
          ]}
        />
      </View>

      {ready === false && (
        <Card style={styles.downloadCard}>
          <Text style={styles.downloadTitle}>Pacote de idiomas offline</Text>
          <Text style={styles.muted}>
            Baixe uma vez os pacotes de português e inglês (cerca de 60 MB). Depois o tradutor funciona sem internet.
          </Text>
          <Button
            label={downloading ? 'Baixando…' : 'Baixar pacotes'}
            icon="cloud-download"
            onPress={download}
            disabled={downloading}
          />
        </Card>
      )}

      {mode === 'translate' ? <TranslateMode /> : <ConversationMode />}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Traduzir: type or dictate, see the translation, listen and save it.
// ---------------------------------------------------------------------------

function TranslateMode() {
  const { addPhrases } = usePhrases();
  const dictation = useDictation();
  const [from, setFrom] = useState<Lang>('pt');
  const [text, setText] = useState('');
  // Last finished translation, tagged with the input it belongs to.
  const [done, setDone] = useState<{ key: string; out: string } | null>(null);
  const to = other(from);
  const source = text.trim();
  const key = `${from}|${source}`;
  const busy = !!source && done?.key !== key;
  const result = source ? (done?.out ?? '') : '';

  // Translate automatically a moment after typing stops.
  useEffect(() => {
    if (!source) return;
    let alive = true;
    const timer = setTimeout(async () => {
      let out: string;
      try {
        out = await translate(source, from, to);
      } catch (e) {
        out = `⚠️ ${(e as Error).message}`;
      }
      if (alive) setDone({ key, out });
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [source, from, to, key]);

  const swap = () => {
    setFrom(to);
    if (result && !result.startsWith('⚠️')) setText(result);
  };

  const save = async () => {
    const english = from === 'en' ? text.trim() : result.trim();
    const portuguese = from === 'pt' ? text.trim() : result.trim();
    const { added } = await addPhrases([{ english, portuguese, category: DEFAULT_CATEGORY }]);
    Alert.alert(
      added ? 'Frase salva' : 'Já existe',
      added ? 'Ela está em "Minhas frases" para você gravar e treinar.' : 'Essa frase em inglês já está no seu vocabulário.',
    );
  };

  const canUseResult = !!result && !busy && !result.startsWith('⚠️');
  const listening = dictation.listening !== null;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.langRow}>
        <Text style={styles.langName}>
          {FLAG[from]} {NAME[from]}
        </Text>
        <Pressable onPress={swap} hitSlop={10} accessibilityLabel="Inverter idiomas" style={styles.swap}>
          <Ionicons name="swap-horizontal" size={22} color={colors.primary} />
        </Pressable>
        <Text style={styles.langName}>
          {FLAG[to]} {NAME[to]}
        </Text>
      </View>

      <Card style={{ gap: spacing.sm }}>
        <TextInput
          value={listening ? dictation.partial : text}
          onChangeText={setText}
          editable={!listening}
          multiline
          scrollEnabled
          placeholder={from === 'pt' ? 'Digite ou fale em português…' : 'Type or speak in English…'}
          placeholderTextColor={colors.textFaint}
          style={[inputStyle, styles.input]}
          textAlignVertical="top"
        />
        <View style={styles.row}>
          <IconButton
            icon={listening ? 'stop' : 'mic'}
            label={listening ? 'Parar' : 'Falar'}
            active={listening}
            activeColor={colors.danger}
            onPress={() => (listening ? dictation.stop() : dictation.start(from, setText))}
          />
          <IconButton icon="close" label="Limpar" disabled={!text} onPress={() => setText('')} />
        </View>
      </Card>

      <Card style={{ gap: spacing.sm, borderColor: colors.primary }}>
        <View style={styles.resultHeader}>
          <Text style={styles.resultLabel}>{NAME[to]}</Text>
          {busy && <ActivityIndicator size="small" color={colors.primary} />}
        </View>
        <Text style={[styles.resultText, !result && { color: colors.textFaint }]} selectable>
          {result || 'A tradução aparece aqui.'}
        </Text>
        {canUseResult && (
          <View style={styles.row}>
            {to === 'en' ? (
              <NativeButton onPlay={(rate) => speak(result, rate, 'en')} />
            ) : (
              <IconButton icon="volume-high" label="Ouvir" onPress={() => speak(result, 1, 'pt')} />
            )}
            <IconButton icon="bookmark" label="Salvar" onPress={save} />
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Conversa: each person taps their language, speaks, and the app says it in the other language.
// ---------------------------------------------------------------------------

type Message = { id: number; from: Lang; original: string; translated: string };

function ConversationMode() {
  const dictation = useDictation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [translating, setTranslating] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const nextId = useRef(1);

  const onHeard = async (from: Lang, original: string) => {
    setTranslating(true);
    try {
      const translated = await translate(original, from, other(from));
      setMessages((m) => [...m, { id: nextId.current++, from, original, translated }]);
      await speak(translated, from === 'pt' ? getNativeSpeed() : 1, other(from));
    } catch (e) {
      Alert.alert('Não foi possível traduzir', (e as Error).message);
    } finally {
      setTranslating(false);
    }
  };

  const talk = (lang: Lang) => {
    if (dictation.listening === lang) dictation.stop();
    else if (!dictation.listening) dictation.start(lang, (text) => onHeard(lang, text));
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.chat}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 && !dictation.listening && (
          <Text style={[styles.muted, { textAlign: 'center', marginTop: spacing.xl }]}>
            Toque no seu idioma e fale. O app traduz e fala em voz alta no outro idioma.
          </Text>
        )}
        {messages.map((m) => (
          <View key={m.id} style={[styles.bubble, m.from === 'pt' ? styles.bubbleRight : styles.bubbleLeft]}>
            <Text style={styles.bubbleOriginal}>{m.original}</Text>
            <Text style={styles.bubbleTranslated}>{m.translated}</Text>
            <Pressable
              onPress={() => speak(m.translated, m.from === 'pt' ? getNativeSpeed() : 1, other(m.from))}
              hitSlop={8}
              style={{ alignSelf: 'flex-end' }}
              accessibilityLabel="Ouvir de novo"
            >
              <Ionicons name="volume-high" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
        {dictation.listening && (
          <View style={[styles.bubble, dictation.listening === 'pt' ? styles.bubbleRight : styles.bubbleLeft, { opacity: 0.7 }]}>
            <Text style={styles.bubbleOriginal}>{dictation.partial || 'Ouvindo…'}</Text>
          </View>
        )}
        {translating && <ActivityIndicator color={colors.primary} />}
      </ScrollView>

      <View style={styles.talkBar}>
        {(['en', 'pt'] as Lang[]).map((lang) => {
          const active = dictation.listening === lang;
          const blocked = (!!dictation.listening && !active) || translating;
          return (
            <Pressable
              key={lang}
              onPress={() => talk(lang)}
              disabled={blocked}
              style={({ pressed }) => [
                styles.talkButton,
                active && { backgroundColor: colors.danger },
                { opacity: blocked ? 0.4 : pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons name={active ? 'stop' : 'mic'} size={26} color="#fff" />
              <Text style={styles.talkLabel}>
                {FLAG[lang]} {lang === 'pt' ? 'Português' : 'English'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {messages.length > 0 && (
        <Pressable onPress={() => setMessages([])} style={styles.clearChat} hitSlop={8}>
          <Text style={styles.clearChatText}>Limpar conversa</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  modeBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  downloadCard: { margin: spacing.lg, marginBottom: 0, gap: spacing.sm, borderColor: colors.accent },
  downloadTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  langRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  langName: { color: colors.text, fontSize: 15, fontWeight: '800', flex: 1, textAlign: 'center' },
  swap: { padding: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt },
  input: { height: 130, lineHeight: 22 },
  row: { flexDirection: 'row', gap: spacing.sm },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resultLabel: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  resultText: { color: colors.text, fontSize: 20, fontWeight: '700', lineHeight: 28 },
  chat: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  bubble: { maxWidth: '85%', borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  bubbleLeft: { alignSelf: 'flex-start', backgroundColor: colors.surfaceAlt, borderBottomLeftRadius: 4 },
  bubbleRight: { alignSelf: 'flex-end', backgroundColor: colors.primaryDim, borderBottomRightRadius: 4 },
  bubbleOriginal: { color: colors.textMuted, fontSize: 14 },
  bubbleTranslated: { color: colors.text, fontSize: 17, fontWeight: '700' },
  talkBar: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  talkButton: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  talkLabel: { color: '#fff', fontWeight: '800', fontSize: 15 },
  clearChat: { alignSelf: 'center', paddingBottom: spacing.md },
  clearChatText: { color: colors.textFaint, fontSize: 13, fontWeight: '600' },
});
