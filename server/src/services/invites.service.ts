import {checkContact,excludedPartners} from './blocks.service';
import crypto from 'crypto';
import {
  invitesCollection,
  usersCollection,
  chatMessagesCollection,
  routesCollection,
  type RunInviteDoc,
} from '../db';
import { sendPushNotification } from './notifications.service';
import { finalizeCompletedRun } from './runs.service';
import { completeSafetyTimersForInvite } from './safety.service';

export interface CreateInviteInput {
  receiver_id: string;
  run_mode: 'pace_partner' | 'running_date';
  target_date: string;
  target_time: string;
  meeting_spot_name: string;
  meeting_lat: number;
  meeting_lng: number;
  planned_distance_km: number;
  message?: string;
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
  message?: string;
  post_run_plan: string | null;
  route_id: string | null;
  status: 'pending' | 'accepted' | 'arrived_at_spot' | 'declined' | 'completed';
  sender_arrived?: boolean;
  receiver_arrived?: boolean;
  sender_arrived_at?: string | null;
  receiver_arrived_at?: string | null;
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
  route?: {
    id: string;
    title: string;
    distance_km: number;
    location_name: string;
  } | null;
}

function serializeInvite(doc: RunInviteDoc): RendezvousInvite {
  return {
    id: doc.id,
    sender_id: doc.sender_id,
    receiver_id: doc.receiver_id,
    run_mode: doc.run_mode,
    target_date: doc.target_date,
    target_time: doc.target_time,
    meeting_spot_name: doc.meeting_spot_name,
    meeting_lat: Number(doc.meeting_lat),
    meeting_lng: Number(doc.meeting_lng),
    planned_distance_km: Number(doc.planned_distance_km),
    message: doc.message,
  post_run_plan: doc.post_run_plan,
    route_id: doc.route_id,
    status: doc.status,
    sender_arrived: Boolean(doc.sender_arrived),
    receiver_arrived: Boolean(doc.receiver_arrived),
    sender_arrived_at: doc.sender_arrived_at ? doc.sender_arrived_at.toISOString() : null,
    receiver_arrived_at: doc.receiver_arrived_at ? doc.receiver_arrived_at.toISOString() : null,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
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

  await checkContact(senderId,input.receiver_id);
  const receiverCheck = await usersCollection().findOne(
    { id: input.receiver_id },
    { projection: { _id: 0, id: 1 } }
  );
  if (!receiverCheck) {
    const error = new Error('Recipient runner not found');
    (error as any).status = 404;
    throw error;
  }

  const senderUser = await usersCollection().findOne(
    { id: senderId },
    { projection: { _id: 0, name: 1 } }
  );
  const senderName = senderUser?.name || 'A runner';

  const id = crypto.randomUUID();
  const now = new Date();
  const doc: RunInviteDoc = {
    id,
    sender_id: senderId,
    receiver_id: input.receiver_id,
    run_mode: input.run_mode || 'pace_partner',
    target_date: input.target_date,
    target_time: input.target_time,
    meeting_spot_name: input.meeting_spot_name,
    meeting_lat: input.meeting_lat,
    meeting_lng: input.meeting_lng,
    planned_distance_km: input.planned_distance_km || 5.0,
    message: input.message,
  post_run_plan: input.post_run_plan || null,
    route_id: input.route_id || null,
    status: 'pending',
    sender_arrived: false,
    receiver_arrived: false,
    sender_arrived_at: null,
    receiver_arrived_at: null,
    created_at: now,
    updated_at: now,
  };

  await invitesCollection().insertOne(doc);

  // Trigger push notification to recipient
  void sendPushNotification(input.receiver_id, {
    title: 'New Run Proposal! 🏃',
    body: `${senderName} proposed a ${input.run_mode === 'running_date' ? 'Running Date' : 'Pace Partner'} run at ${input.meeting_spot_name}`,
    data: { type: 'new_invite', inviteId: id },
  });

  return serializeInvite(doc);
}

export async function getInvites(
  userId: string,
  filter: 'incoming' | 'outgoing' | 'all' = 'all'
): Promise<RendezvousInvite[]> {
  let queryFilter: Record<string, unknown> = {
    $or: [{ sender_id: userId }, { receiver_id: userId }],
  };
  if (filter === 'incoming') {
    queryFilter = { receiver_id: userId };
  } else if (filter === 'outgoing') {
    queryFilter = { sender_id: userId };
  }

  const excluded=await excludedPartners(userId);
  const inviteDocs = await invitesCollection()
    .find(queryFilter, { projection: { _id: 0 } })
    .sort({ created_at: -1 })
    .toArray();

  if (inviteDocs.length === 0) return [];

  const userIds = Array.from(
    new Set(inviteDocs.flatMap((inv) => [inv.sender_id, inv.receiver_id]))
  );
  const routeIds = Array.from(
    new Set(inviteDocs.map((inv) => inv.route_id).filter((id): id is string => Boolean(id)))
  );

  const [users, routes] = await Promise.all([
    usersCollection()
      .find(
        { id: { $in: userIds } },
        { projection: { _id: 0, id: 1, name: 1, avatar_url: 1, pace_min_per_km: 1 } }
      )
      .toArray(),
    routeIds.length > 0
      ? routesCollection()
          .find(
            { id: { $in: routeIds } },
            { projection: { _id: 0, id: 1, title: 1, distance_km: 1, location_name: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const routeMap = new Map(routes.map((r) => [r.id, r]));

  return inviteDocs
    .filter((row) => !excluded.has(row.sender_id) && !excluded.has(row.receiver_id) && userMap.has(row.sender_id) && userMap.has(row.receiver_id))
    .map((row) => {
      const sender = userMap.get(row.sender_id)!;
      const receiver = userMap.get(row.receiver_id)!;
      const attachedRoute = row.route_id ? routeMap.get(row.route_id) : undefined;
      return {
        ...serializeInvite(row),
        sender: {
          id: sender.id,
          name: sender.name,
          avatar_url: sender.avatar_url,
          pace_min_per_km: Number(sender.pace_min_per_km),
        },
        receiver: {
          id: receiver.id,
          name: receiver.name,
          avatar_url: receiver.avatar_url,
          pace_min_per_km: Number(receiver.pace_min_per_km),
        },
        route: attachedRoute
          ? {
              id: attachedRoute.id,
              title: attachedRoute.title,
              distance_km: Number(attachedRoute.distance_km),
              location_name: attachedRoute.location_name,
            }
          : null,
      };
    });
}

export async function updateInviteStatus(
  userId: string,
  inviteId: string,
  newStatus: 'accepted' | 'declined' | 'completed' | 'arrived_at_spot'
): Promise<RendezvousInvite> {
  const invite = await invitesCollection().findOne(
    { id: inviteId },
    { projection: { _id: 0 } }
  );

  if (!invite) {
    const error = new Error('Invite not found');
    (error as any).status = 404;
    throw error;
  }

  await checkContact(invite.sender_id,invite.receiver_id);
  const participants = await usersCollection()
    .find(
      { id: { $in: [invite.sender_id, invite.receiver_id] } },
      { projection: { _id: 0, id: 1, name: 1 } }
    )
    .toArray();
  const participantNames = new Map(participants.map((p) => [p.id, p.name]));
  const senderName = participantNames.get(invite.sender_id) || 'Runner';
  const receiverName = participantNames.get(invite.receiver_id) || 'Runner';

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

    const updated = await invitesCollection().findOneAndUpdate(
      { id: inviteId },
      { $set: { status: newStatus, updated_at: new Date() } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!updated) throw new Error('Invite not found');

    if (newStatus === 'accepted') {
      void sendPushNotification(invite.sender_id, {
        title: 'Rendezvous Accepted! 🚀',
        body: `${receiverName} accepted your proposal for ${invite.meeting_spot_name}!`,
        data: { type: 'invite_accepted', inviteId },
      });
    } else {
      void sendPushNotification(invite.sender_id, {
        title: 'Rendezvous Update',
        body: `${receiverName} was unable to accept the run proposal.`,
        data: { type: 'invite_declined', inviteId },
      });
    }

    return serializeInvite(updated);
  }

  if (newStatus === 'arrived_at_spot') {
    if (invite.sender_id !== userId && invite.receiver_id !== userId) {
      const error = new Error('Only participants of this rendezvous can check in at the spot');
      (error as any).status = 403;
      throw error;
    }
    if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot') {
      const error = new Error('Only accepted invites can record arrival at the meeting spot');
      (error as any).status = 400;
      throw error;
    }

    const isSender = invite.sender_id === userId;
    const partnerId = isSender ? invite.receiver_id : invite.sender_id;
    const myName = isSender ? senderName : receiverName;
    const now = new Date();

    const arrivalUpdate: Partial<RunInviteDoc> = isSender
      ? { sender_arrived: true, sender_arrived_at: now }
      : { receiver_arrived: true, receiver_arrived_at: now };

    const updated = await invitesCollection().findOneAndUpdate(
      { id: inviteId },
      {
        $set: {
          status: 'arrived_at_spot',
          ...arrivalUpdate,
          updated_at: now,
        },
      },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!updated) throw new Error('Invite not found');

    // Notify partner immediately via push notification
    void sendPushNotification(partnerId, {
      title: 'Partner Arrived! 📍',
      body: `${myName} has arrived at ${invite.meeting_spot_name}! Look out for them.`,
      data: { type: 'partner_arrived', inviteId },
    });

    // Insert an automated announcement message in chat
    await chatMessagesCollection().insertOne({
      id: crypto.randomUUID(),
      invite_id: inviteId,
      sender_id: userId,
      content: `📍 I have arrived at ${invite.meeting_spot_name}!`,
      sent_at: now,
    });

    return serializeInvite(updated);
  }

  if (newStatus === 'completed') {
    if (invite.sender_id !== userId && invite.receiver_id !== userId) {
      const error = new Error('Only participants of this rendezvous can mark it completed');
      (error as any).status = 403;
      throw error;
    }
    if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot') {
      const error = new Error('Only accepted or active rendezvous can be marked as completed');
      (error as any).status = 400;
      throw error;
    }

    const updated = await invitesCollection().findOneAndUpdate(
      { id: inviteId, status: { $in: ['accepted', 'arrived_at_spot'] } },
      { $set: { status: newStatus, updated_at: new Date() } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!updated) {
      const error = new Error('Only accepted or active rendezvous can be marked as completed');
      (error as any).status = 400;
      throw error;
    }

    await finalizeCompletedRun(updated);
    await completeSafetyTimersForInvite(inviteId);

    const partnerId = invite.sender_id === userId ? invite.receiver_id : invite.sender_id;
    void sendPushNotification(partnerId, {
      title: 'Run Completed! 🎉',
      body: 'Great session together! Rate your partner & claim your post-run cafe perk.',
      data: { type: 'run_completed', inviteId },
    });

    return serializeInvite(updated);
  }

  const error = new Error('Invalid status update');
  (error as any).status = 400;
  throw error;
}
