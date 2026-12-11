import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { SUPABASE_KEY, SUPABASE_URL } from '@/config/supabase';

import { getMeta, setMeta } from './db';

/** False until src/config/supabase.ts is filled in: the friends option stays hidden. */
export const friendsConfigured = !!SUPABASE_URL && !!SUPABASE_KEY;

let client: SupabaseClient | null = null;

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
  created_at: string;
};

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

export async function sendMessage(msg: Omit<FriendMessage, 'id' | 'created_at'>): Promise<FriendMessage> {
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
      (payload) => onMessage(payload.new as FriendMessage),
    )
    .subscribe();
  return () => {
    void sb().removeChannel(channel);
  };
}
