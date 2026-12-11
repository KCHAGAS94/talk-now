import { translate } from 'offline-translator';
import { useCallback, useEffect, useRef, useState } from 'react';

import { playFile, speak } from './audio';
import {
  friendsConfigured,
  getFriends,
  getMyCode,
  getMyName,
  loadHistory,
  saveFriends,
  saveMyName,
  sendMessage,
  subscribeInbox,
  uploadVoice,
  type Friend,
  type FriendMessage,
} from './friends';
import { getNativeSpeed } from './nativeSpeed';

type Chat = { code: string; list: FriendMessage[]; loading: boolean; error: string | null };

function addUnique(list: FriendMessage[], m: FriendMessage): FriendMessage[] {
  return list.some((x) => x.id === m.id) ? list : [...list, m];
}

/**
 * Friends chat state. Online only while the Conversa screen is open (`enabled`):
 * the real-time connection is closed when it unmounts (battery).
 */
export function useFriends(enabled: boolean) {
  const on = enabled && friendsConfigured;
  const [me, setMe] = useState<string | null>(null);
  const [myName, setMyName] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [unread, setUnread] = useState<string[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const friendsRef = useRef<Friend[]>([]);
  const activeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!on) return;
    let alive = true;
    Promise.all([getMyCode(), getMyName(), getFriends()]).then(([code, name, list]) => {
      if (!alive) return;
      friendsRef.current = list;
      setMe(code);
      setMyName(name);
      setFriends(list);
    });
    return () => {
      alive = false;
    };
  }, [on]);

  const storeFriends = useCallback((list: Friend[]) => {
    friendsRef.current = list;
    setFriends(list);
    void saveFriends(list);
  }, []);

  /** Fills in the Portuguese line when the sender had no offline translation. */
  const fillTranslation = useCallback((m: FriendMessage) => {
    if (m.pt || !m.en) return;
    translate(m.en, 'en', 'pt')
      .then((pt) =>
        setChat((c) => (c ? { ...c, list: c.list.map((x) => (x.id === m.id ? { ...x, pt } : x)) } : c)),
      )
      .catch(() => {});
  }, []);

  // Real-time inbox.
  useEffect(() => {
    if (!on || !me) return;
    return subscribeInbox(me, (m) => {
      // Someone new wrote to me: they become a contact automatically.
      if (!friendsRef.current.some((f) => f.code === m.from_code)) {
        storeFriends([...friendsRef.current, { code: m.from_code, name: m.from_name || m.from_code }]);
      }
      if (activeRef.current === m.from_code) {
        setChat((c) => (c && c.code === m.from_code ? { ...c, list: addUnique(c.list, m) } : c));
        fillTranslation(m);
        // Plays the friend's own voice; text-only messages are read by the English voice.
        if (m.audio_url) void playFile(m.audio_url);
        else void speak(m.en, getNativeSpeed(), 'en');
      } else {
        setUnread((u) => (u.includes(m.from_code) ? u : [...u, m.from_code]));
      }
    });
  }, [on, me, storeFriends, fillTranslation]);

  const open = useCallback(
    (code: string) => {
      if (!me) return;
      activeRef.current = code;
      setUnread((u) => u.filter((c) => c !== code));
      setChat({ code, list: [], loading: true, error: null });
      loadHistory(me, code)
        .then((list) => {
          setChat((c) => {
            if (!c || c.code !== code) return c;
            // Keep anything that arrived while loading.
            let merged = list;
            for (const m of c.list) merged = addUnique(merged, m);
            return { ...c, list: merged, loading: false };
          });
          list.forEach(fillTranslation);
        })
        .catch((e: Error) =>
          setChat((c) => (c && c.code === code ? { ...c, loading: false, error: e.message } : c)),
        );
    },
    [me, fillTranslation],
  );

  const close = useCallback(() => {
    activeRef.current = null;
    setChat(null);
  }, []);

  /**
   * Sends to the open chat: English + Portuguese, optionally the pronunciation and
   * the user's own voice (local file, uploaded first). Throws with a readable message on failure.
   */
  const send = useCallback(
    async (en: string, pt: string, extra?: { phonetic?: string; voiceUri?: string }) => {
      const code = activeRef.current;
      if (!me || !code) return;
      const audio_url = extra?.voiceUri ? await uploadVoice(me, extra.voiceUri) : '';
      const m = await sendMessage({
        from_code: me,
        to_code: code,
        from_name: myName,
        en,
        pt,
        phonetic: extra?.phonetic ?? '',
        audio_url,
      });
      setChat((c) => (c && c.code === code ? { ...c, list: addUnique(c.list, m) } : c));
    },
    [me, myName],
  );

  const rename = useCallback(async (name: string) => {
    await saveMyName(name);
    setMyName(name.trim().slice(0, 40));
  }, []);

  const addFriend = useCallback(
    (friend: Friend) => {
      const rest = friendsRef.current.filter((f) => f.code !== friend.code);
      storeFriends([...rest, friend]);
    },
    [storeFriends],
  );

  const removeFriend = useCallback(
    (code: string) => storeFriends(friendsRef.current.filter((f) => f.code !== code)),
    [storeFriends],
  );

  return { available: friendsConfigured, me, myName, friends, unread, chat, open, close, send, rename, addFriend, removeFriend };
}

export type FriendsApi = ReturnType<typeof useFriends>;
