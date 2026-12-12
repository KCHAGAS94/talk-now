import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { normalizeCode } from '@/lib/friends';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import type { FriendsApi } from '@/lib/useFriends';

import { Button, SectionLabel } from './ui';

/** `active`/`onPick` value for the AI teacher (friend codes are uppercase letters and digits only). */
export const AI_PARTNER = '@ai';

type Props = {
  visible: boolean;
  onClose: () => void;
  api: FriendsApi;
  /** Friend code of the open chat; null = Loop (the bot); AI_PARTNER = AI teacher. */
  active: string | null;
  onPick: (code: string | null) => void;
};

/** Picks who to talk to: the AI teacher, Loop (bot) or a friend who shared their app code. */
export function FriendsSheet({ visible, onClose, ...rest }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
        {visible && <SheetBody onClose={onClose} {...rest} />}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetBody({ onClose, api, active, onPick }: Omit<Props, 'visible'>) {
  const [name, setName] = useState(api.myName);
  const [code, setCode] = useState('');
  const [friendName, setFriendName] = useState('');
  const hasName = api.myName.trim().length > 0;

  const pick = (c: string | null) => {
    onPick(c);
    onClose();
  };

  const saveName = () => {
    if (name.trim() !== api.myName) void api.rename(name);
  };

  const add = () => {
    const c = normalizeCode(code);
    if (c.length < 4) return Alert.alert('Código inválido', 'Peça o código que aparece no app da outra pessoa.');
    if (c === api.me) return Alert.alert('Esse é o seu código', 'Digite o código da outra pessoa.');
    api.addFriend({ code: c, name: friendName.trim() || c });
    setCode('');
    setFriendName('');
    pick(c);
  };

  const share = () => {
    if (!api.me) return;
    void Share.share({
      message: `Vamos praticar inglês juntos no MyEnglishLoop! Na aba Tradutor → Conversa, adicione meu código: ${api.me}`,
    });
  };

  const confirmRemove = (c: string, n: string) =>
    Alert.alert('Remover contato?', `${n} sai da sua lista. As mensagens continuam no servidor.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => api.removeFriend(c) },
    ]);

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>Conversar com</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fechar">
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <Row
          icon="🎓"
          title="Professor IA"
          subtitle="Conversa com as frases que você já aprendeu, corrige e orienta (internet + chave em Progresso)"
          selected={active === AI_PARTNER}
          onPress={() => pick(AI_PARTNER)}
        />
        <Row icon="🤖" title="Loop" subtitle="Robô de prática, sem internet" selected={active === null} onPress={() => pick(null)} />

        {!api.available ? (
          <Text style={styles.muted}>
            Conversa com amigos ainda não configurada: falta preencher o servidor em src/config/supabase.ts.
          </Text>
        ) : (
          <>
            {api.friends.map((f) => (
              <Row
                key={f.code}
                icon="👤"
                title={f.name}
                subtitle={`Código ${f.code}`}
                selected={active === f.code}
                dot={api.unread.includes(f.code)}
                disabled={!hasName}
                onPress={() => pick(f.code)}
                onLongPress={() => confirmRemove(f.code, f.name)}
              />
            ))}

            <View style={styles.box}>
              <SectionLabel>Seu nome (a outra pessoa vê)</SectionLabel>
              <TextInput
                value={name}
                onChangeText={setName}
                onBlur={saveName}
                onSubmitEditing={saveName}
                placeholder="Como você quer aparecer"
                placeholderTextColor={colors.textFaint}
                maxLength={40}
                style={[inputStyle, !hasName && { borderColor: colors.warning }]}
              />
              <SectionLabel>Seu código</SectionLabel>
              <View style={styles.codeRow}>
                <Text style={styles.code} selectable>
                  {api.me ?? '…'}
                </Text>
                <Button label="Enviar código" icon="share-social" variant="secondary" onPress={share} />
              </View>
            </View>

            <View style={styles.box}>
              <SectionLabel>Adicionar amigo pelo código</SectionLabel>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(normalizeCode(t))}
                placeholder="Código (ex.: K7MX2Q)"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="characters"
                autoCorrect={false}
                style={inputStyle}
              />
              <TextInput
                value={friendName}
                onChangeText={setFriendName}
                placeholder="Nome dele(a) (opcional)"
                placeholderTextColor={colors.textFaint}
                maxLength={40}
                style={inputStyle}
              />
              {!hasName && <Text style={styles.warn}>Digite o seu nome acima antes de conversar.</Text>}
              <Button label="Adicionar e conversar" icon="person-add" onPress={add} disabled={!hasName || code.length < 4} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Row({
  icon,
  title,
  subtitle,
  selected,
  dot,
  disabled,
  onPress,
  onLongPress,
}: {
  icon: string;
  title: string;
  subtitle: string;
  selected: boolean;
  dot?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        selected && { borderColor: colors.primary },
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={styles.rowIcon}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.muted}>{subtitle}</Text>
      </View>
      {dot && <View style={styles.dot} />}
      {selected && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  warn: { color: colors.warning, fontSize: 13, fontWeight: '600' },
  box: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  code: { color: colors.accent, fontSize: 26, fontWeight: '900', letterSpacing: 3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowIcon: { fontSize: 24 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
});
