import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ChatAttachment,
  ChatMessage,
  Friendship,
} from '../domain/models/social';
import {
  DEMO_RIVAL_CYNTHIA_ID,
  DEMO_RIVAL_RED_ID,
  DEMO_USER_ID,
  DEMO_USERNAME,
  useAuthStore,
} from './useAuthStore';

export const SOCIAL_STORAGE_KEY = 'poke-builder-social-v1';

export function buildConversationId(userAId: string, userBId: string): string {
  return [userAId, userBId].sort().join('__');
}

interface SocialActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

interface SocialState {
  friendships: Friendship[];
  messages: ChatMessage[];
  seededUserIds: string[];
  initSocialForUser: (userId: string) => Promise<void>;
  sendFriendRequest: (targetUsername: string) => Promise<SocialActionResult>;
  acceptFriendRequest: (friendshipId: string) => Promise<void>;
  declineFriendRequest: (friendshipId: string) => Promise<void>;
  cancelFriendRequest: (friendshipId: string) => Promise<void>;
  removeFriend: (friendshipId: string) => Promise<void>;
  sendMessage: (
    recipientId: string,
    text: string,
    attachment?: ChatAttachment
  ) => Promise<SocialActionResult>;
  markConversationAsRead: (friendUserId: string) => void;
  clearConversation: (friendUserId: string) => void;
}

export const useSocialStore = create<SocialState>()(
  persist(
    (set, get) => ({
      friendships: [],
      messages: [],
      seededUserIds: [],

      initSocialForUser: async (userId) => {
        if (!userId) return;
        try {
          const [fRes, mRes] = await Promise.all([
            fetch(`/api/friendships/${userId}`, { cache: 'no-store' }),
            fetch(`/api/messages/${userId}`, { cache: 'no-store' }),
          ]);
          const fData = await fRes.json();
          const mData = await mRes.json();
          if (fData.ok && mData.ok) {
            const current = get();
            const sameFriendships =
              JSON.stringify(current.friendships) === JSON.stringify(fData.friendships);
            const sameMessages =
              JSON.stringify(current.messages) === JSON.stringify(mData.messages);

            if (!sameFriendships || !sameMessages) {
              set({
                friendships: fData.friendships,
                messages: mData.messages,
              });
            }
            return;
          }
        } catch {
          // fallback para seed local se offline
        }

        const { seededUserIds, friendships, messages } = get();
        if (seededUserIds.includes(userId)) return;

        const now = new Date().toISOString();
        const nextFriendships = [...friendships];
        const nextMessages = [...messages];

        if (userId === DEMO_USER_ID && nextFriendships.length === 0) {
          const cynthiaFriendshipId = 'seed-friend-cynthia';
          nextFriendships.push({
            id: cynthiaFriendshipId,
            requesterId: DEMO_RIVAL_CYNTHIA_ID,
            requesterUsername: 'cynthia',
            addresseeId: DEMO_USER_ID,
            addresseeUsername: DEMO_USERNAME,
            status: 'accepted',
            createdAt: now,
            updatedAt: now,
          });

          nextFriendships.push({
            id: 'seed-friend-red',
            requesterId: DEMO_RIVAL_RED_ID,
            requesterUsername: 'red',
            addresseeId: DEMO_USER_ID,
            addresseeUsername: DEMO_USERNAME,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
          });

          nextMessages.push({
            id: 'seed-msg-1',
            conversationId: buildConversationId(DEMO_USER_ID, DEMO_RIVAL_CYNTHIA_ID),
            senderId: DEMO_RIVAL_CYNTHIA_ID,
            senderUsername: 'cynthia',
            recipientId: DEMO_USER_ID,
            text: 'Olá! Bem-vindo ao chat de treinadores. Você pode me enviar mensagens, compartilhar regulações ou convites de campeonato por aqui!',
            createdAt: now,
            readAt: null,
          });
        }

        set({
          friendships: nextFriendships,
          messages: nextMessages,
          seededUserIds: [...seededUserIds, userId],
        });
      },

      sendFriendRequest: async (targetUsernameInput) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Faça login para adicionar amigos.' };
        }

        const trimmed = targetUsernameInput.trim();
        if (!trimmed) {
          return { ok: false, error: 'Digite o nome de usuário do treinador.' };
        }

        try {
          const res = await fetch('/api/friendships/request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requesterId: session.userId, targetUsername: trimmed }),
          });
          const data = await res.json();
          if (data.ok) {
            try {
              const fRes = await fetch(`/api/friendships/${session.userId}`, { cache: 'no-store' });
              const fData = await fRes.json();
              if (fData.ok) set({ friendships: fData.friendships });
            } catch {}
            return { ok: true, message: data.message || `Solicitação enviada para ${trimmed}!` };
          } else if (data.error) {
            return { ok: false, error: data.error };
          }
        } catch {
          // fallback para modo local
        }

        const normalized = trimmed.toLowerCase();
        if (normalized === session.username.toLowerCase()) {
          return { ok: false, error: 'Você não pode adicionar a si mesmo.' };
        }

        const currentUsers = useAuthStore.getState().users;
        const targetUser = currentUsers.find(
          (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized
        );
        if (!targetUser) {
          return {
            ok: false,
            error: `Treinador "${trimmed}" não encontrado. Confira se ele já criou uma conta.`,
          };
        }

        const existing = get().friendships.find(
          (f) =>
            (f.requesterId === session.userId && f.addresseeId === targetUser.id) ||
            (f.requesterId === targetUser.id && f.addresseeId === session.userId)
        );

        const now = new Date().toISOString();

        if (existing) {
          if (existing.status === 'accepted') {
            return {
              ok: false,
              error: `Você e ${targetUser.username} já são amigos!`,
            };
          }

          if (existing.status === 'pending') {
            if (existing.requesterId === session.userId) {
              return {
                ok: false,
                error: `Você já enviou uma solicitação pendente para ${targetUser.username}.`,
              };
            }

            set((state) => ({
              friendships: state.friendships.map((f) =>
                f.id === existing.id
                  ? { ...f, status: 'accepted', updatedAt: now }
                  : f
              ),
            }));
            return {
              ok: true,
              message: `Solicitação de ${targetUser.username} aceita! Vocês agora são amigos.`,
            };
          }

          set((state) => ({
            friendships: state.friendships.map((f) =>
              f.id === existing.id
                ? {
                    ...f,
                    requesterId: session.userId,
                    requesterUsername: session.username,
                    addresseeId: targetUser.id,
                    addresseeUsername: targetUser.username,
                    status: 'pending',
                    updatedAt: now,
                  }
                : f
            ),
          }));
          return {
            ok: true,
            message: `Solicitação de amizade enviada para ${targetUser.username}!`,
          };
        }

        const newFriendship: Friendship = {
          id: crypto.randomUUID(),
          requesterId: session.userId,
          requesterUsername: session.username,
          addresseeId: targetUser.id,
          addresseeUsername: targetUser.username,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };

        set((state) => ({
          friendships: [newFriendship, ...state.friendships],
        }));

        return {
          ok: true,
          message: `Solicitação de amizade enviada para ${targetUser.username}!`,
        };
      },

      acceptFriendRequest: async (friendshipId) => {
        const session = useAuthStore.getState().session;
        try {
          await fetch(`/api/friendships/${friendshipId}/accept`, { method: 'POST' });
          if (session) {
            const fRes = await fetch(`/api/friendships/${session.userId}`, { cache: 'no-store' });
            const fData = await fRes.json();
            if (fData.ok) {
              set({ friendships: fData.friendships });
              return;
            }
          }
        } catch {}

        const now = new Date().toISOString();
        set((state) => ({
          friendships: state.friendships.map((f) =>
            f.id === friendshipId ? { ...f, status: 'accepted', updatedAt: now } : f
          ),
        }));
      },

      declineFriendRequest: async (friendshipId) => {
        const session = useAuthStore.getState().session;
        try {
          await fetch(`/api/friendships/${friendshipId}/decline`, { method: 'POST' });
          if (session) {
            const fRes = await fetch(`/api/friendships/${session.userId}`, { cache: 'no-store' });
            const fData = await fRes.json();
            if (fData.ok) {
              set({ friendships: fData.friendships });
              return;
            }
          }
        } catch {}

        set((state) => ({
          friendships: state.friendships.filter((f) => f.id !== friendshipId),
        }));
      },

      cancelFriendRequest: async (friendshipId) => {
        const session = useAuthStore.getState().session;
        try {
          await fetch(`/api/friendships/${friendshipId}/cancel`, { method: 'POST' });
          if (session) {
            const fRes = await fetch(`/api/friendships/${session.userId}`, { cache: 'no-store' });
            const fData = await fRes.json();
            if (fData.ok) {
              set({ friendships: fData.friendships });
              return;
            }
          }
        } catch {}

        set((state) => ({
          friendships: state.friendships.filter((f) => f.id !== friendshipId),
        }));
      },

      removeFriend: async (friendshipId) => {
        const session = useAuthStore.getState().session;
        try {
          await fetch(`/api/friendships/${friendshipId}`, { method: 'DELETE' });
          if (session) {
            const fRes = await fetch(`/api/friendships/${session.userId}`, { cache: 'no-store' });
            const fData = await fRes.json();
            if (fData.ok) {
              set({ friendships: fData.friendships });
              return;
            }
          }
        } catch {}

        set((state) => ({
          friendships: state.friendships.filter((f) => f.id !== friendshipId),
        }));
      },

      sendMessage: async (recipientId, text, attachment) => {
        const session = useAuthStore.getState().session;
        if (!session) {
          return { ok: false, error: 'Sessão expirada. Faça login novamente.' };
        }

        const trimmed = text.trim();
        if (!trimmed && !attachment) {
          return { ok: false, error: 'Digite uma mensagem antes de enviar.' };
        }

        const isFriend = get().friendships.some(
          (f) =>
            f.status === 'accepted' &&
            ((f.requesterId === session.userId && f.addresseeId === recipientId) ||
              (f.requesterId === recipientId && f.addresseeId === session.userId))
        );

        if (!isFriend) {
          return {
            ok: false,
            error: 'Vocês precisam ser amigos para trocar mensagens.',
          };
        }

        try {
          const res = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderId: session.userId,
              senderUsername: session.username,
              recipientId,
              text: trimmed,
              attachment,
            }),
          });
          const data = await res.json();
          if (data.ok) {
            try {
              const mRes = await fetch(`/api/messages/${session.userId}`, { cache: 'no-store' });
              const mData = await mRes.json();
              if (mData.ok) set({ messages: mData.messages });
            } catch {}
            return { ok: true };
          } else if (data.error) {
            return { ok: false, error: data.error };
          }
        } catch {
          // fallback para modo local
        }

        const newMsg: ChatMessage = {
          id: crypto.randomUUID(),
          conversationId: buildConversationId(session.userId, recipientId),
          senderId: session.userId,
          senderUsername: session.username,
          recipientId,
          text: trimmed,
          attachment,
          createdAt: new Date().toISOString(),
          readAt: null,
        };

        set((state) => ({
          messages: [...state.messages, newMsg],
        }));

        return { ok: true };
      },

      markConversationAsRead: (friendUserId) => {
        const session = useAuthStore.getState().session;
        if (!session) return;

        const convId = buildConversationId(session.userId, friendUserId);
        const hasUnread = get().messages.some(
          (m) =>
            m.conversationId === convId &&
            m.recipientId === session.userId &&
            !m.readAt
        );
        if (!hasUnread) return;

        const now = new Date().toISOString();
        set((state) => ({
          messages: state.messages.map((m) =>
            m.conversationId === convId &&
            m.recipientId === session.userId &&
            !m.readAt
              ? { ...m, readAt: now }
              : m
          ),
        }));

        void fetch('/api/messages/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: session.userId, friendUserId }),
        }).catch(() => {});
      },

      clearConversation: (friendUserId) => {
        const session = useAuthStore.getState().session;
        if (!session) return;

        const convId = buildConversationId(session.userId, friendUserId);
        set((state) => ({
          messages: state.messages.filter((m) => m.conversationId !== convId),
        }));

        void fetch(`/api/messages/${session.userId}/${friendUserId}`, {
          method: 'DELETE',
        }).catch(() => {});
      },
    }),
    {
      name: SOCIAL_STORAGE_KEY,
    }
  )
);

// Sincroniza mensagens e solicitações em tempo real entre abas do navegador
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SOCIAL_STORAGE_KEY) {
      void useSocialStore.persist.rehydrate();
    } else if (event.key === 'poke-builder-users-v1') {
      void useAuthStore.getState().syncUsersFromStorage();
    }
  });
}
