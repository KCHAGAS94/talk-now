import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { downloadModels, isTranslatorAvailable, modelsReady, translate, type Lang } from 'offline-translator';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AI_PARTNER, FriendsSheet } from '@/components/FriendsSheet';
import { teacherReply, TEACHER_GREETING, TEACHER_GREETING_PT, type TeacherTurn } from '@/lib/aiCoach';
import { NativeButton } from '@/components/NativeButton';
import { Button, Card, EmptyState, IconButton, Segmented } from '@/components/ui';
import { playFile, speak, stopAll } from '@/lib/audio';
import { grammarTip, GREETING, GREETING_PT, newChatState, reply, type ChatState } from '@/lib/chatPartner';
import { practicePhrases } from '@/lib/course';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { buildVocab } from '@/lib/vocabChat';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import { DEFAULT_CATEGORY } from '@/lib/types';
import { useDictation } from '@/lib/useDictation';
import { useFriends } from '@/lib/useFriends';
import { buildPhoneticDict, phoneticFor, phoneticParts } from '@/lib/phonetics';
import { useSpeechRecorder } from '@/lib/useSpeechRecorder';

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
// Conversa: practice speaking English with Loop (the bot) or with a friend who
// shared their app code. Same screen for both: English bubbles with the
// Portuguese translation, "Como se diz?" and "Speak English".
// ---------------------------------------------------------------------------

type ChatMsg = {
  id: number;
  who: 'bot' | 'me';
  text: string;
  pt?: string;
  tip?: string;
  source?: string;
  /** Pronunciation help, e.g. "Ái láik pít-sa". */
  phonetic?: string;
  /** The person's own voice (friends chat). */
  audio?: string;
};

/** A voice message recorded for a friend, waiting to be sent. `pt` is undefined while translating. */
type Draft = { uri: string; text: string; phonetic: string; pt?: string };

const firstMessage = (ai = false): ChatMsg[] => [
  ai ? { id: 0, who: 'bot', text: TEACHER_GREETING, pt: TEACHER_GREETING_PT } : { id: 0, who: 'bot', text: GREETING, pt: GREETING_PT },
];

function ConversationMode() {
  const dictation = useDictation();
  // Android draws the app under its navigation bar (edge-to-edge): keep the buttons above it.
  const insets = useSafeAreaInsets();
  const friends = useFriends(true);
  const { progress, phrases } = usePhrases();
  // Pronunciation help learned from the phonetics of your phrases.
  const phoneticDict = useMemo(() => buildPhoneticDict(phrases), [phrases]);
  const [draft, setDraft] = useState<Draft | null>(null);
  // With a friend, "Speak English" records your voice and shows what the phone understood before sending.
  const voice = useSpeechRecorder(
    useCallback(
      (_key: string, uri: string, heard: string | null) => {
        const text = heard ?? '';
        setDraft({ uri, text, phonetic: text ? phoneticFor(text, phoneticDict) : '', pt: text ? undefined : '' });
        if (!text) return;
        // Portuguese line shows up a moment later (offline translator).
        translate(text, 'en', 'pt')
          .catch(() => '')
          .then((pt) => setDraft((d) => (d && d.uri === uri ? { ...d, pt } : d)));
      },
      [phoneticDict],
    ),
  );
  // Loop talks with what the user already learned: unlocked course days + "Minhas frases".
  const vocab = useMemo(() => buildVocab(practicePhrases(progress, true)), [progress]);
  const [botMessages, setBotMessages] = useState<ChatMsg[]>(firstMessage);
  // false = each translation hides behind "Revelar"; the eye at the top shows them all.
  const [showPt, setShowPt] = useState(false);
  const [hint, setHint] = useState<{ pt: string; en: string } | null>(null);
  const [helping, setHelping] = useState(false);
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  // Without a friend open: Loop (offline bot) or the AI teacher.
  const [aiMode, setAiMode] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const chatRef = useRef<ChatState | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const nextId = useRef(1);

  // null = talking to Loop (the bot).
  const friendChat = friends.chat;
  const friend = friendChat ? friends.friends.find((f) => f.code === friendChat.code) : undefined;
  const ai = !friendChat && aiMode;
  const partnerName = friendChat ? (friend?.name ?? friendChat.code) : ai ? 'Professor IA' : 'Loop';
  const partnerIcon = friendChat ? '👤' : ai ? '🎓' : '🤖';

  const messages: ChatMsg[] = friendChat
    ? friendChat.list.map((m) => {
        const mine = m.from_code === friends.me;
        return {
          id: m.id,
          who: mine ? 'me' : 'bot',
          text: m.en,
          pt: m.pt,
          tip: mine ? grammarTip(m.en) : undefined,
          phonetic: m.phonetic || phoneticFor(m.en, phoneticDict),
          audio: m.audio_url || undefined,
        };
      })
    : botMessages;
  const setMessages = setBotMessages;

  const chat = () => (chatRef.current ??= newChatState());

  /** Sends one message to the friend: English + Portuguese + pronunciation (+ your voice), so both sides see everything. */
  const sendToFriend = async (en: string, pt?: string, voiceUri?: string) => {
    setSending(true);
    try {
      let ptText = pt;
      if (ptText === undefined) ptText = await translate(en, 'en', 'pt').catch(() => '');
      await friends.send(en, ptText, { phonetic: phoneticFor(en, phoneticDict), voiceUri });
      return true;
    } catch (e) {
      Alert.alert('Mensagem não enviada', `Verifique a internet e tente de novo.\n\n${(e as Error).message}`);
      return false;
    } finally {
      setSending(false);
    }
  };

  // Your own message in Portuguese, behind "Revelar" (the draft's translation when there is one).
  const addMyTranslation = (id: number, said: string, pt?: string) => {
    if (pt) return;
    translate(said, 'en', 'pt')
      .then((t) => setMessages((m) => m.map((x) => (x.id === id ? { ...x, pt: t } : x))))
      .catch(() => {});
  };

  /** AI partner: talks naturally, following what you say, and corrects your speech (shown under your bubble). */
  const askTeacher = async (said: string, pt?: string) => {
    const meId = nextId.current++;
    const history: TeacherTurn[] = [
      ...botMessages.filter((m) => m.id !== 0 && !m.text.startsWith('⚠️')).map((m) => ({ role: m.who === 'me' ? ('user' as const) : ('assistant' as const), text: m.text })),
      { role: 'user', text: said },
    ];
    setMessages((m) => [...m, { id: meId, who: 'me', text: said, pt }]);
    addMyTranslation(meId, said, pt);
    setAiThinking(true);
    try {
      const where = progress.current ? `curso no Nível ${progress.current.level}, Dia ${progress.current.day}` : 'curso concluído';
      const { reply: text, fix } = await teacherReply(history, where);
      const botId = nextId.current++;
      setMessages((m) => [
        ...m.map((x) => (x.id === meId && fix ? { ...x, tip: fix } : x)),
        { id: botId, who: 'bot', text },
      ]);
      translate(text, 'en', 'pt')
        .then((pt) => setMessages((m) => m.map((x) => (x.id === botId ? { ...x, pt } : x))))
        .catch(() => {});
      await speak(text, getNativeSpeed(), 'en');
    } catch (e) {
      setMessages((m) => [...m, { id: nextId.current++, who: 'bot', text: `⚠️ ${(e as Error).message}` }]);
    } finally {
      setAiThinking(false);
    }
  };

  const onHeard = async (said: string, pt?: string) => {
    setHint(null);
    if (friendChat) {
      await sendToFriend(said);
      return;
    }
    if (ai) {
      await askTeacher(said, pt);
      return;
    }
    const state = chat();
    state.vocab = vocab;
    const bot = reply(said, state);
    const meId = nextId.current++;
    const botId = nextId.current++;
    setMessages((m) => [
      ...m,
      { id: meId, who: 'me', text: said, tip: bot.tip, pt },
      { id: botId, who: 'bot', text: bot.text, source: bot.source },
    ]);
    addMyTranslation(meId, said, pt);
    // Translation shows up a moment later; the voice doesn't wait for it.
    translate(bot.text, 'en', 'pt')
      .then((pt) => setMessages((m) => m.map((x) => (x.id === botId ? { ...x, pt } : x))))
      .catch(() => {});
    await speak(bot.text, bot.slow ? Math.min(0.75, getNativeSpeed()) : getNativeSpeed(), 'en');
  };

  // "Como se diz?": speak in Portuguese, get the English sentence to repeat.
  const askHelp = () => {
    if (dictation.listening === 'pt') return dictation.stop();
    dictation.start('pt', async (pt) => {
      setHelping(true);
      try {
        const en = await translate(pt, 'pt', 'en');
        setHint({ pt, en });
        await speak(en, getNativeSpeed(), 'en');
      } catch (e) {
        Alert.alert('Não foi possível traduzir', (e as Error).message);
      } finally {
        setHelping(false);
      }
    });
  };

  // Every partner: record until Stop (no cut-off when you pause), review what the phone understood, then send.
  const talk = () => {
    if (voice.isRecording) void voice.stop();
    else if (!dictation.listening) {
      void stopAll();
      setHint(null);
      setDraft(null);
      void voice.start('chat');
    }
  };

  const sendDraft = async () => {
    if (!draft?.text) return;
    if (!friendChat) {
      const { text: said, pt } = draft;
      setDraft(null);
      await onHeard(said, pt || undefined);
      return;
    }
    // Reuse the translation already shown (undefined = still translating: sendToFriend translates).
    if (await sendToFriend(draft.text, draft.pt || undefined, draft.uri)) setDraft(null);
  };

  const restart = (withAi = ai) => {
    void stopAll();
    chatRef.current = newChatState();
    setHint(null);
    setMessages(firstMessage(withAi));
  };

  const pickPartner = (code: string | null) => {
    void stopAll();
    setHint(null);
    setDraft(null);
    if (code && code !== AI_PARTNER) return friends.open(code);
    friends.close();
    const wantAi = code === AI_PARTNER;
    if (wantAi !== aiMode) {
      setAiMode(wantAi);
      restart(wantAi);
    }
  };

  const listening = dictation.listening;
  const recording = voice.isRecording;
  const unreadOthers = friends.unread.filter((c) => c !== friendChat?.code).length;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.chatTools}>
        <Pressable onPress={() => setPicking(true)} hitSlop={8} style={[styles.chip, styles.partnerChip]}>
          <Text style={styles.chipText}>{partnerIcon}</Text>
          <Text style={[styles.chipText, { color: colors.text }]} numberOfLines={1}>
            {partnerName}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
          {unreadOthers > 0 && <View style={styles.unreadDot} />}
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setShowPt((v) => !v)} hitSlop={8} style={styles.chip}>
          <Ionicons name={showPt ? 'eye' : 'eye-off'} size={14} color={colors.textMuted} />
          <Text style={styles.chipText}>Tradução</Text>
        </Pressable>
        {!friendChat && (
          <Pressable onPress={() => restart()} hitSlop={8} style={styles.chip}>
            <Ionicons name="refresh" size={14} color={colors.textMuted} />
            <Text style={styles.chipText}>Nova conversa</Text>
          </Pressable>
        )}
      </View>

      <FriendsSheet
        visible={picking}
        onClose={() => setPicking(false)}
        api={friends}
        active={friendChat?.code ?? (ai ? AI_PARTNER : null)}
        onPick={pickPartner}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.chat}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {friendChat?.loading && <ActivityIndicator color={colors.primary} />}
        {!!friendChat?.error && <Text style={styles.muted}>⚠️ Sem conexão: {friendChat.error}</Text>}
        {friendChat && !friendChat.loading && !friendChat.error && messages.length === 0 && (
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            Comece a conversa com {partnerName}! Fale em inglês ou use “Como se diz?”: toda mensagem chega em inglês com a
            tradução em português.
          </Text>
        )}
        {messages.map((m) =>
          m.who === 'bot' ? (
            <View key={m.id} style={[styles.bubble, styles.bubbleLeft]}>
              <Text style={styles.botName}>
                {partnerIcon} {partnerName}
              </Text>
              {!!m.phonetic && <Text style={styles.phonetic}>{phoneticParts(m.phonetic, m.text)}</Text>}
              <Text style={styles.bubbleText} selectable>
                {m.text}
              </Text>
              <RevealPt pt={m.pt} showAll={showPt} />
              {!!m.source && <Text style={styles.source}>📚 Do seu vocabulário · {m.source}</Text>}
              <PlayIcon audio={m.audio} text={m.text} />
            </View>
          ) : (
            <View key={m.id} style={{ alignSelf: 'flex-end', maxWidth: '85%', gap: 4 }}>
              <View style={[styles.bubble, styles.bubbleRight, { maxWidth: '100%' }]}>
                {friendChat && !!m.phonetic && <Text style={styles.phonetic}>{phoneticParts(m.phonetic, m.text)}</Text>}
                <Text style={styles.bubbleText}>{m.text}</Text>
                <RevealPt pt={m.pt} showAll={showPt} />
                {friendChat && <PlayIcon audio={m.audio} text={m.text} />}
              </View>
              {!!m.tip && <Text style={styles.tip}>💡 {m.tip}</Text>}
            </View>
          ),
        )}
        {ai && aiThinking && (
          <View style={[styles.bubble, styles.bubbleLeft, { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.muted}>Professor pensando…</Text>
          </View>
        )}
        {(listening === 'en' || recording) && (
          <View style={[styles.bubble, styles.bubbleRight, { opacity: 0.7 }]}>
            <Text style={styles.bubbleText}>{recording ? '🎙️ Gravando… toque em Stop quando terminar' : dictation.partial || 'Listening…'}</Text>
          </View>
        )}
      </ScrollView>

      {draft && !recording && (
        <View style={styles.hint}>
          {draft.text ? (
            <>
              <Text style={styles.muted}>O app entendeu:</Text>
              {!!draft.phonetic && <Text style={styles.phonetic}>{phoneticParts(draft.phonetic, draft.text)}</Text>}
              <Text style={[styles.draftText, { color: colors.success }]} selectable>
                ✓ {draft.text}
              </Text>
              {draft.pt === undefined ? (
                <ActivityIndicator size="small" color={colors.textMuted} style={{ alignSelf: 'flex-start' }} />
              ) : (
                <RevealPt key={draft.uri} pt={draft.pt} showAll={showPt} />
              )}
            </>
          ) : (
            <Text style={[styles.draftText, { color: colors.danger }]}>✗ O app não entendeu. Fale de novo, mais perto do microfone.</Text>
          )}
          <View style={styles.draftRow}>
            <IconButton icon="play" label="Ouvir" onPress={() => playFile(draft.uri)} />
            <IconButton icon="trash" label="Descartar" onPress={() => setDraft(null)} />
            {!!draft.text && (
              <IconButton icon="send" label={sending ? 'Enviando…' : 'Enviar'} disabled={sending} onPress={sendDraft} />
            )}
          </View>
        </View>
      )}

      {(hint || listening === 'pt' || helping) && (
        <View style={styles.hint}>
          {listening === 'pt' ? (
            <Text style={styles.muted}>🇧🇷 {dictation.partial || 'Fale em português o que você quer dizer…'}</Text>
          ) : helping ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            hint && (
              <>
                <Text style={styles.muted}>Para dizer “{hint.pt}”, fale:</Text>
                <View style={styles.hintRow}>
                  <Text style={styles.hintEn} selectable>
                    {hint.en}
                  </Text>
                  <Pressable onPress={() => speak(hint.en, getNativeSpeed(), 'en')} hitSlop={8} accessibilityLabel="Ouvir">
                    <Ionicons name="volume-high" size={20} color={colors.primary} />
                  </Pressable>
                  <Pressable onPress={() => setHint(null)} hitSlop={8} accessibilityLabel="Fechar">
                    <Ionicons name="close" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
                {/* With a friend: send the English sentence as it is (both see EN + PT). */}
                {friendChat && (
                  <Button
                    label={sending ? 'Enviando…' : `Enviar para ${partnerName}`}
                    icon="send"
                    disabled={sending}
                    onPress={async () => {
                      if (await sendToFriend(hint.en, hint.pt)) setHint(null);
                    }}
                  />
                )}
              </>
            )
          )}
        </View>
      )}

      <View style={[styles.talkBar, { paddingBottom: spacing.lg + insets.bottom }]}>
        <Pressable
          onPress={askHelp}
          disabled={listening === 'en' || recording || helping}
          style={({ pressed }) => [
            styles.helpButton,
            listening === 'pt' && { backgroundColor: colors.danger },
            { opacity: listening === 'en' || recording || helping ? 0.4 : pressed ? 0.8 : 1 },
          ]}
          accessibilityLabel="Como se diz em inglês?"
        >
          <Ionicons name={listening === 'pt' ? 'stop' : 'help-circle'} size={22} color="#fff" />
          <Text style={styles.helpLabel}>🇧🇷 Como{'\n'}se diz?</Text>
        </Pressable>
        <Pressable
          onPress={talk}
          disabled={listening === 'pt' || helping || sending || aiThinking}
          style={({ pressed }) => [
            styles.talkButton,
            (listening === 'en' || recording) && { backgroundColor: colors.danger },
            { opacity: listening === 'pt' || helping || sending || aiThinking ? 0.4 : pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name={listening === 'en' || recording ? 'stop' : 'mic'} size={26} color="#fff" />
          <Text style={styles.talkLabel}>{listening === 'en' || recording ? 'Stop' : '🇺🇸 Speak English'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Portuguese translation hidden behind "Revelar" (try to understand the English first).
 * `showAll` (the "Tradução" eye at the top) shows every translation at once.
 */
function RevealPt({ pt, showAll }: { pt?: string; showAll: boolean }) {
  const [open, setOpen] = useState(false);
  if (!pt) return null;
  if (showAll) return <Text style={styles.bubblePt}>{pt}</Text>;
  return (
    <>
      {open && <Text style={styles.bubblePt}>{pt}</Text>}
      <Text style={styles.reveal} onPress={() => setOpen((o) => !o)} suppressHighlighting>
        {open ? 'Ocultar' : 'Revelar'}
      </Text>
    </>
  );
}

/** Plays the person's own voice when there is one, otherwise the English voice reads the text. */
function PlayIcon({ audio, text }: { audio?: string; text: string }) {
  return (
    <Pressable
      onPress={() => (audio ? playFile(audio) : speak(text, getNativeSpeed(), 'en'))}
      hitSlop={8}
      style={{ alignSelf: 'flex-end' }}
      accessibilityLabel={audio ? 'Ouvir a voz' : 'Ouvir de novo'}
    >
      <Ionicons name={audio ? 'play-circle' : 'volume-high'} size={audio ? 22 : 18} color={colors.textMuted} />
    </Pressable>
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
  botName: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  bubbleText: { color: colors.text, fontSize: 17, fontWeight: '600', lineHeight: 24 },
  bubblePt: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  source: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  tip: { color: colors.accent, fontSize: 13, lineHeight: 18, textAlign: 'right' },
  chatTools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
  chipText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  partnerChip: { maxWidth: 160, borderWidth: 1, borderColor: colors.primary },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  hint: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    gap: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  hintEn: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '800' },
  phonetic: { color: colors.accent, fontSize: 14, fontStyle: 'italic' },
  draftRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  draftText: { fontSize: 18, fontWeight: '800', lineHeight: 25 },
  reveal: { color: colors.primary, fontSize: 13, fontWeight: '700', alignSelf: 'flex-start', paddingVertical: 2 },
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
  helpButton: {
    width: 96,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  helpLabel: { color: '#fff', fontWeight: '700', fontSize: 12, textAlign: 'center' },
});
