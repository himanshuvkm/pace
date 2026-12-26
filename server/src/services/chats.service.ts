import {checkContact} from './blocks.service';
import crypto from 'crypto';
import { chatMessagesCollection, invitesCollection, usersCollection } from '../db';
import { sendPushNotification } from './notifications.service';

export interface ChatMessage {
  id: string;
  invite_id: string;
  sender_id: string;
  content: string;
  sent_at: string;
  sender_name?: string;
  sender_avatar?: string | null;
}

export async function getChatMessages(userId: string, inviteId: string): Promise<ChatMessage[]> {
  const invite = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
  if (!invite) {
    const error = new Error('Rendezvous invite not found');
    (error as any).status = 404;
    throw error;
  }

  if (invite.sender_id !== userId && invite.receiver_id !== userId) {
    const error = new Error('You are not authorized to view messages for this invite');
    (error as any).status = 403;
    throw error;
  }

  if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot' && invite.status !== 'completed') {
    const error = new Error('Chat unlocks only after the run invite has been accepted');
    (error as any).status = 400;
    throw error;
  }

  const messages = await chatMessagesCollection()
    .find({ invite_id: inviteId }, { projection: { _id: 0 } })
    .sort({ sent_at: 1 })
    .toArray();

  if (messages.length === 0) return [];

  const senderIds = Array.from(new Set(messages.map((m) => m.sender_id)));
  const senders = await usersCollection()
    .find({ id: { $in: senderIds } }, { projection: { _id: 0, id: 1, name: 1, avatar_url: 1 } })
    .toArray();
  const senderMap = new Map(senders.map((u) => [u.id, u]));

  return messages.map((m) => {
    const sender = senderMap.get(m.sender_id);
    return {
      id: m.id,
      invite_id: m.invite_id,
      sender_id: m.sender_id,
      content: m.content,
      sent_at: m.sent_at.toISOString(),
      sender_name: sender?.name,
      sender_avatar: sender?.avatar_url ?? null,
    };
  });
}

export async function sendChatMessage(
  userId: string,
  inviteId: string,
  content: string
): Promise<ChatMessage> {
  const trimmed = content.trim();
  if (!trimmed) {
    const error = new Error('Message content cannot be empty');
    (error as any).status = 400;
    throw error;
  }

  const invite = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
  if (!invite) {
    const error = new Error('Rendezvous invite not found');
    (error as any).status = 404;
    throw error;
  }

  if (invite.sender_id !== userId && invite.receiver_id !== userId) {
    const error = new Error('You are not authorized to post messages to this invite');
    (error as any).status = 403;
    throw error;
  }

  await checkContact(invite.sender_id,invite.receiver_id);
  if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot') {
    const error = new Error('Chat is only available for accepted invites');
    (error as any).status = 400;
    throw error;
  }

  const id = crypto.randomUUID();
  const sentAt = new Date();
  await chatMessagesCollection().insertOne({
    id,
    invite_id: inviteId,
    sender_id: userId,
    content: trimmed,
    sent_at: sentAt,
  });

  const sender = await usersCollection().findOne(
    { id: userId },
    { projection: { _id: 0, name: 1, avatar_url: 1 } }
  );

  const senderName = sender?.name || 'Runner';
  const otherUserId = invite.sender_id === userId ? invite.receiver_id : invite.sender_id;

  // Send push notification to the chat partner
  void sendPushNotification(otherUserId, {
    title: senderName,
    body: trimmed,
    data: { type: 'chat_message', inviteId },
  });

  return {
    id,
    invite_id: inviteId,
    sender_id: userId,
    content: trimmed,
    sent_at: sentAt.toISOString(),
    sender_name: senderName,
    sender_avatar: sender?.avatar_url ?? null,
  };
}
