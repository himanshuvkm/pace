import crypto from 'crypto';
import { query } from '../db';

export interface CreateInviteInput {
  receiver_id: string;
  run_mode: 'pace_partner' | 'running_date';
  target_date: string;
  target_time: string;
  meeting_spot_name: string;
  meeting_lat: number;
  meeting_lng: number;
  planned_distance_km: number;
  post_run_plan?: string;
  route_id?: string;
}

export interface RendezvousInvite {
  id: string;
  sender_id: string;
  receiver_id: string;
  run_mode: 'pace_partner' | 'running_date';
  target_date: string;
  target_time: string;
  meeting_spot_name: string;
  meeting_lat: number;
  meeting_lng: number;
  planned_distance_km: number;
  post_run_plan: string | null;
  route_id: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  created_at: string;
  updated_at: string;
  sender?: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
  };
  receiver?: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
  };
}

export async function createInvite(
  senderId: string,
  input: CreateInviteInput
): Promise<RendezvousInvite> {
  if (senderId === input.receiver_id) {
    const error = new Error('Cannot send a rendezvous invite to yourself');
    (error as any).status = 400;
    throw error;
  }

  const receiverCheck = await query('SELECT id FROM users WHERE id = $1', [input.receiver_id]);
  if (receiverCheck.rows.length === 0) {
    const error = new Error('Recipient runner not found');
    (error as any).status = 404;
    throw error;
  }

  const id = crypto.randomUUID();
  const res = await query<any>(
    `INSERT INTO run_invites (
      id, sender_id, receiver_id, run_mode, target_date, target_time,
      meeting_spot_name, meeting_lat, meeting_lng, planned_distance_km,
      post_run_plan, route_id, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending')
    RETURNING *`,
    [
      id,
      senderId,
      input.receiver_id,
      input.run_mode || 'pace_partner',
      input.target_date,
      input.target_time,
      input.meeting_spot_name,
      input.meeting_lat,
      input.meeting_lng,
      input.planned_distance_km || 5.0,
      input.post_run_plan || null,
      input.route_id || null,
    ]
  );

  return res.rows[0];
}

export async function getInvites(
  userId: string,
  filter: 'incoming' | 'outgoing' | 'all' = 'all'
): Promise<RendezvousInvite[]> {
  let whereClause = '(i.sender_id = $1 OR i.receiver_id = $1)';
  if (filter === 'incoming') {
    whereClause = 'i.receiver_id = $1';
  } else if (filter === 'outgoing') {
    whereClause = 'i.sender_id = $1';
  }

  const res = await query<any>(
    `SELECT i.*,
            s.name as sender_name, s.avatar_url as sender_avatar, s.pace_min_per_km as sender_pace,
            r.name as receiver_name, r.avatar_url as receiver_avatar, r.pace_min_per_km as receiver_pace
     FROM run_invites i
     JOIN users s ON i.sender_id = s.id
     JOIN users r ON i.receiver_id = r.id
     WHERE ${whereClause}
     ORDER BY i.created_at DESC`,
    [userId]
  );

  return res.rows.map((row) => ({
    id: row.id,
    sender_id: row.sender_id,
    receiver_id: row.receiver_id,
    run_mode: row.run_mode,
    target_date: row.target_date,
    target_time: row.target_time,
    meeting_spot_name: row.meeting_spot_name,
    meeting_lat: Number(row.meeting_lat),
    meeting_lng: Number(row.meeting_lng),
    planned_distance_km: Number(row.planned_distance_km),
    post_run_plan: row.post_run_plan,
    route_id: row.route_id,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    sender: {
      id: row.sender_id,
      name: row.sender_name,
      avatar_url: row.sender_avatar,
      pace_min_per_km: Number(row.sender_pace),
    },
    receiver: {
      id: row.receiver_id,
      name: row.receiver_name,
      avatar_url: row.receiver_avatar,
      pace_min_per_km: Number(row.receiver_pace),
    },
  }));
}

export async function updateInviteStatus(
  userId: string,
  inviteId: string,
  newStatus: 'accepted' | 'declined' | 'completed'
): Promise<RendezvousInvite> {
  const check = await query<any>('SELECT * FROM run_invites WHERE id = $1', [inviteId]);
  if (check.rows.length === 0) {
    const error = new Error('Invite not found');
    (error as any).status = 404;
    throw error;
  }

  const invite = check.rows[0];

  if (newStatus === 'accepted' || newStatus === 'declined') {
    if (invite.receiver_id !== userId) {
      const error = new Error('Only the recipient can accept or decline this invite');
      (error as any).status = 403;
      throw error;
    }
    if (invite.status !== 'pending') {
      const error = new Error(`Cannot change status of an invite that is already ${invite.status}`);
      (error as any).status = 400;
      throw error;
    }
  } else if (newStatus === 'completed') {
    if (invite.sender_id !== userId && invite.receiver_id !== userId) {
      const error = new Error('Only participants of this rendezvous can mark it completed');
      (error as any).status = 403;
      throw error;
    }
    if (invite.status !== 'accepted') {
      const error = new Error('Only accepted invites can be marked as completed');
      (error as any).status = 400;
      throw error;
    }
  } else {
    const error = new Error('Invalid status update');
    (error as any).status = 400;
    throw error;
  }

  const updated = await query<any>(
    `UPDATE run_invites
     SET status = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING *`,
    [newStatus, inviteId]
  );

  return updated.rows[0];
}
