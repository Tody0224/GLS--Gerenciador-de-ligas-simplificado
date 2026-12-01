import { PortableRegulationInput } from '../serializers/regulationSerializer';
import { BattleFormat } from './regulation';
import { SeriesFormat } from './tournament';

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface Friendship {
  id: string;
  requesterId: string;
  requesterUsername: string;
  addresseeId: string;
  addresseeUsername: string;
  status: FriendRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export type ChatAttachment =
  | {
      type: 'regulation';
      regulation: PortableRegulationInput;
    }
  | {
      type: 'tournament_invite';
      tournamentId: string;
      tournamentName: string;
      inviteCode: string;
      seriesFormat: SeriesFormat;
      battleFormat: BattleFormat;
    };

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  recipientId: string;
  text: string;
  attachment?: ChatAttachment;
  createdAt: string;
  readAt?: string | null;
}

export interface FriendContactView {
  friendshipId: string;
  friendUserId: string;
  friendUsername: string;
  since: string;
  lastMessage: ChatMessage | null;
  unreadCount: number;
}
