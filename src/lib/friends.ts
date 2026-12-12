import 'react-native-url-polyfill/auto';

import { createClient, FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { File } from 'expo-file-system';

import { SUPABASE_KEY, SUPABASE_URL } from '@/config/supabase';

import { getMeta, setMeta } from './db';

/** False until src/config/supabase.ts is filled in: the friends option stays hidden. */
export const friendsConfigured = !!SUPABASE_URL && !!SUPABASE_KEY;

let client: SupabaseClient | null = null;

/** Calls a Supabase Edge Function (same project as the friends chat). */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().functions.invoke(name, { body });
  if (error instanceof FunctionsHttpError) {
    const status = (error.context as Response).status;
    if (status === 404) throw new Error(`A função "${name}" não foi publicada no Supabase.`);
    if (status === 401) throw new Error(`A função "${name}" recusou o acesso: desligue "Verify JWT" nela no Supabase.`);
    throw new Error(`O servidor da IA deu erro (${status}).`);
  }
  if (error instanceof FunctionsFetchError) throw new Error('Sem conexão com o servidor. Verifique a internet.');
  if (error) throw new Error(error.message);
  return data as T;
}

function sb(): SupabaseClient {
  if (!friendsConfigured) throw new Error('Conversa com amigos não configurada.');
  // No login: nothing to persist or refresh.
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

export type Friend = { code: string; name: string };

export type FriendMessage = {
  id: number;
  from_code: string;
  to_code: string;
  from_name: string;
  en: string;
  pt: string;
  /** Brazilian-style pronunciation of `en` ('' = none). */
  phonetic: string;
  /** Public URL of the sender's own voice ('' = text only). */
  audio_url: string;
  created_at: string;
};

export type NewFriendMessage = Omit<FriendMessage, 'id' | 'created_at'>;

// ---------- my identity and contacts (stored on the device) ----------

// No 0/O or 1/I: easy to read out loud and type.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export async function getMyCode(): Promise<string> {
  const saved = await getMeta('friendCode');
  if (saved) return saved;
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  await setMeta('friendCode', code);
  return code;
}

export async function getMyName(): Promise<string> {
  return (await getMeta('friendName')) ?? '';
}

export async function saveMyName(name: string): Promise<void> {
  await setMeta('friendName', name.trim().slice(0, 40));
}

export async function getFriends(): Promise<Friend[]> {
  try {
    return JSON.parse((await getMeta('friends')) ?? '[]') as Friend[];
  } catch {
    return [];
  }
}

export async function saveFriends(friends: Friend[]): Promise<void> {
  await setMeta('friends', JSON.stringify(friends));
}

// ---------- messages (online) ----------

/** Last messages between me and a friend, oldest first. */
export async function loadHistory(me: string, friend: string): Promise<FriendMessage[]> {
  // Codes are A-Z/0-9 only (normalizeCode), so they are safe inside the filter.
  const { data, error } = await sb()
    .from('messages')
    .select('*')
    .or(`and(from_code.eq.${me},to_code.eq.${friend}),and(from_code.eq.${friend},to_code.eq.${me})`)
    .order('id', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data as FriendMessage[]).reverse();
}

const VOICE_BUCKET = 'voices';

/** Uploads a voice recording (WAV from the speech recognizer) and returns its public URL. */
export async function uploadVoice(me: string, localUri: string): Promise<string> {
  const bytes = await new File(localUri).arrayBuffer();
  const path = `${me}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`;
  const { error } = await sb().storage.from(VOICE_BUCKET).upload(path, bytes, { contentType: 'audio/wav' });
  if (error) throw new Error(error.message);
  return sb().storage.from(VOICE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function sendMessage(msg: NewFriendMessage): Promise<FriendMessage> {
  const { data, error } = await sb().from('messages').insert(msg).select().single();
  if (error) throw new Error(error.message);
  return data as FriendMessage;
}

/** Calls `onMessage` for every new message sent to me. Returns the unsubscribe function. */
export function subscribeInbox(me: string, onMessage: (m: FriendMessage) => void): () => void {
  const channel = sb()
    .channel(`inbox-${me}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `to_code=eq.${me}` },
      (payload: { new: unknown }) => onMessage(payload.new as FriendMessage),
    )
    .subscribe();
  return () => {
    void sb().removeChannel(channel);
  };
}
