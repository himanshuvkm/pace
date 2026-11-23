import crypto from 'crypto';
import { query } from '../db';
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
  const inviteRes = await query<any>('SELECT * FROM run_invites WHERE id = $1', [inviteId]);
  if (inviteRes.rows.length === 0) {
    const error = new Error('Rendezvous invite not found');
    (error as any).status = 404;
    throw error;
  }

  const invite = inviteRes.rows[0];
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

  const messagesRes = await query<any>(
    `SELECT m.id, m.invite_id, m.sender_id, m.content, m.sent_at,
            u.name as sender_name, u.avatar_url as sender_avatar
     FROM chat_messages m
     JOIN users u ON m.sender_id = u.id
     WHERE m.invite_id = $1
     ORDER BY m.sent_at ASC`,
    [inviteId]
  );

  return messagesRes.rows;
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

  const inviteRes = await query<any>('SELECT * FROM run_invites WHERE id = $1', [inviteId]);
  if (inviteRes.rows.length === 0) {
    const error = new Error('Rendezvous invite not found');
    (error as any).status = 404;
    throw error;
  }

  const invite = inviteRes.rows[0];
  if (invite.sender_id !== userId && invite.receiver_id !== userId) {
    const error = new Error('You are not authorized to post messages to this invite');
    (error as any).status = 403;
    throw error;
  }

  if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot') {
    const error = new Error('Chat is only available for accepted invites');
    (error as any).status = 400;
    throw error;
  }

  const id = crypto.randomUUID();
  const insertRes = await query<any>(
    `INSERT INTO chat_messages (id, invite_id, sender_id, content)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [id, inviteId, userId, trimmed]
  );

  const senderRes = await query<{ name: string; avatar_url: string | null }>(
    'SELECT name, avatar_url FROM users WHERE id = $1',
    [userId]
  );

  const senderName = senderRes.rows[0]?.name || 'Runner';
  const otherUserId = invite.sender_id === userId ? invite.receiver_id : invite.sender_id;

  // Send push notification to the chat partner
  void sendPushNotification(otherUserId, {
    title: senderName,
    body: trimmed,
    data: { type: 'chat_message', inviteId },
  });

  return {
    ...insertRes.rows[0],
    sender_name: senderName,
    sender_avatar: senderRes.rows[0]?.avatar_url,
  };
}
