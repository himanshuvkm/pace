import crypto from 'crypto';
import {
  cafePartnersCollection,
  invitesCollection,
  runReviewsCollection,
  usersCollection,
  vouchersCollection,
  type CafePartnerDoc,
  type RunInviteDoc,
  type RunReviewDoc,
  type VoucherDoc,
} from '../db';
import { haversineDistanceKm } from './runners.service';
import { sendPushNotification } from './notifications.service';

export const ALLOWED_ENDORSEMENTS = [
  '#Punctual',
  '#GreatPacer',
  '#GreatConversations',
  '#NegativeSplitter',
] as const;

export type PaceAccuracy = 'faster' | 'spot_on' | 'slower';

export interface SubmitRunReviewInput {
  pace_accuracy: PaceAccuracy;
  endorsements?: string[];
  notes?: string;
}

export interface SerializedRunReview {
  id: string;
  invite_id: string;
  reviewer_id: string;
  reviewee_id: string;
  pace_accuracy: PaceAccuracy;
  endorsements: string[];
  notes: string;
  created_at: string;
}

export interface SerializedVoucher {
  id: string;
  code: string;
  user_id: string;
  invite_id: string;
  cafe_id: string;
  cafe_name: string;
  cafe_address: string;
  cafe_logo_url: string;
  discount_pct: number;
  perk_label: string;
  distance_to_spot_km: number;
  redeemed: boolean;
  redeemed_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface CafeWithDistance extends CafePartnerDoc {
  distance_km?: number;
}

function createHttpError(message: string, status: number): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

function serializeReview(doc: RunReviewDoc): SerializedRunReview {
  return {
    id: doc.id,
    invite_id: doc.invite_id,
    reviewer_id: doc.reviewer_id,
    reviewee_id: doc.reviewee_id,
    pace_accuracy: doc.pace_accuracy,
    endorsements: Array.isArray(doc.endorsements) ? doc.endorsements : [],
    notes: doc.notes || '',
    created_at: doc.created_at.toISOString(),
  };
}

function serializeVoucher(doc: VoucherDoc): SerializedVoucher {
  return {
    id: doc.id,
    code: doc.code,
    user_id: doc.user_id,
    invite_id: doc.invite_id,
    cafe_id: doc.cafe_id,
    cafe_name: doc.cafe_name,
    cafe_address: doc.cafe_address,
    cafe_logo_url: doc.cafe_logo_url,
    discount_pct: Number(doc.discount_pct),
    perk_label: doc.perk_label,
    distance_to_spot_km: Number(doc.distance_to_spot_km),
    redeemed: Boolean(doc.redeemed),
    redeemed_at: doc.redeemed_at ? doc.redeemed_at.toISOString() : null,
    expires_at: doc.expires_at.toISOString(),
    created_at: doc.created_at.toISOString(),
  };
}

export async function findNearestPartnerCafe(
  lat: number,
  lng: number,
  maxDistanceKm = 2.0
): Promise<{ cafe: CafePartnerDoc; distanceKm: number } | null> {
  const cafes = await cafePartnersCollection()
    .find({ active: true }, { projection: { _id: 0 } })
    .toArray();

  let bestMatch: { cafe: CafePartnerDoc; distanceKm: number } | null = null;
  for (const cafe of cafes) {
    const distanceKm = haversineDistanceKm(lat, lng, cafe.lat, cafe.lng);
    if (distanceKm <= maxDistanceKm) {
      if (!bestMatch || distanceKm < bestMatch.distanceKm) {
        bestMatch = { cafe, distanceKm };
      }
    }
  }
  return bestMatch;
}

function buildVoucherCode(inviteId: string, userId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${inviteId}:${userId}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `PACE-${hash.slice(0, 4)}-${hash.slice(4, 8)}`;
}

export async function issueVouchersForCompletedInvite(
  invite: RunInviteDoc
): Promise<SerializedVoucher[]> {
  const nearby = await findNearestPartnerCafe(invite.meeting_lat, invite.meeting_lng, 2.0);
  if (!nearby) return [];

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const participantIds = [invite.sender_id, invite.receiver_id];

  for (const participantId of participantIds) {
    const voucherDoc: VoucherDoc = {
      id: crypto.randomUUID(),
      code: buildVoucherCode(invite.id, participantId),
      user_id: participantId,
      invite_id: invite.id,
      cafe_id: nearby.cafe.id,
      cafe_name: nearby.cafe.name,
      cafe_address: nearby.cafe.address,
      cafe_logo_url: nearby.cafe.logo_url,
      discount_pct: nearby.cafe.discount_pct,
      perk_label: nearby.cafe.perk_label,
      distance_to_spot_km: nearby.distanceKm,
      redeemed: false,
      redeemed_at: null,
      expires_at: expiresAt,
      created_at: now,
    };

    await vouchersCollection().updateOne(
      { invite_id: invite.id, user_id: participantId },
      { $setOnInsert: voucherDoc },
      { upsert: true }
    );
  }

  const docs = await vouchersCollection()
    .find({ invite_id: invite.id }, { projection: { _id: 0 } })
    .toArray();
  return docs.map(serializeVoucher);
}

export async function finalizeCompletedRun(invite: RunInviteDoc): Promise<SerializedVoucher[]> {
  const now = new Date();
  await usersCollection().updateMany(
    { id: { $in: [invite.sender_id, invite.receiver_id] } },
    {
      $inc: { streak_count: 1, total_runs_completed: 1 },
      $set: { updated_at: now },
    }
  );

  return issueVouchersForCompletedInvite(invite);
}

export async function submitRunReview(
  reviewerId: string,
  inviteId: string,
  input: SubmitRunReviewInput
) {
  if (!['faster', 'spot_on', 'slower'].includes(input.pace_accuracy)) {
    throw createHttpError('pace_accuracy must be one of: faster, spot_on, slower', 400);
  }

  let invite = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
  if (!invite) {
    throw createHttpError('Rendezvous invite not found', 404);
  }

  if (invite.sender_id !== reviewerId && invite.receiver_id !== reviewerId) {
    throw createHttpError('Only participants of this run can submit a review', 403);
  }

  if (invite.status === 'pending' || invite.status === 'declined') {
    throw createHttpError('Cannot review a run that was not accepted or completed', 400);
  }

  // Transition accepted/arrived invites directly to completed if submitted via review modal
  if (invite.status === 'accepted' || invite.status === 'arrived_at_spot') {
    const transitioned = await invitesCollection().findOneAndUpdate(
      { id: inviteId, status: { $in: ['accepted', 'arrived_at_spot'] } },
      { $set: { status: 'completed', updated_at: new Date() } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (transitioned) {
      invite = transitioned;
      await finalizeCompletedRun(transitioned);
      const partnerId = invite.sender_id === reviewerId ? invite.receiver_id : invite.sender_id;
      void sendPushNotification(partnerId, {
        title: 'Run Completed! 🎉',
        body: 'Great session together! Rate the run & claim your post-run cafe perk.',
        data: { type: 'run_completed', inviteId },
      });
    } else {
      const refreshed = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
      if (refreshed) invite = refreshed;
    }
  }

  const existing = await runReviewsCollection().findOne(
    { invite_id: inviteId, reviewer_id: reviewerId },
    { projection: { _id: 0, id: 1 } }
  );
  if (existing) {
    throw createHttpError('You have already submitted a review for this run', 409);
  }

  const revieweeId = invite.sender_id === reviewerId ? invite.receiver_id : invite.sender_id;
  const validEndorsements = Array.from(
    new Set((input.endorsements || []).filter((tag): tag is string =>
      (ALLOWED_ENDORSEMENTS as readonly string[]).includes(tag)
    ))
  );

  const reviewDoc: RunReviewDoc = {
    id: crypto.randomUUID(),
    invite_id: inviteId,
    reviewer_id: reviewerId,
    reviewee_id: revieweeId,
    pace_accuracy: input.pace_accuracy,
    endorsements: validEndorsements,
    notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, 400) : '',
    created_at: new Date(),
  };

  await runReviewsCollection().insertOne(reviewDoc);

  // Compute reputation delta and endorsement increments
  const baseReputation = input.pace_accuracy === 'spot_on' ? 15 : 8;
  const endorsementBonus = validEndorsements.length * 5;
  const reputationDelta = baseReputation + endorsementBonus;

  const incPayload: Record<string, number> = {
    reputation_score: reputationDelta,
  };
  for (const tag of validEndorsements) {
    const cleanKey = tag.replace(/^#/, '');
    incPayload[`endorsement_counts.${cleanKey}`] = 1;
  }

  const updatedPartner = await usersCollection().findOneAndUpdate(
    { id: revieweeId },
    { $inc: incPayload, $set: { updated_at: new Date() } },
    {
      returnDocument: 'after',
      projection: {
        _id: 0,
        id: 1,
        name: 1,
        reputation_score: 1,
        streak_count: 1,
        total_runs_completed: 1,
        endorsement_counts: 1,
      },
    }
  );

  // Ensure vouchers exist if a partner cafe is within 2 km
  await issueVouchersForCompletedInvite(invite);
  const myVoucherDoc = await vouchersCollection().findOne(
    { invite_id: inviteId, user_id: reviewerId },
    { projection: { _id: 0 } }
  );

  return {
    review: serializeReview(reviewDoc),
    voucher: myVoucherDoc ? serializeVoucher(myVoucherDoc) : null,
    partner: updatedPartner
      ? {
          id: updatedPartner.id,
          name: updatedPartner.name,
          reputation_score: Number(updatedPartner.reputation_score ?? 100),
          streak_count: Number(updatedPartner.streak_count ?? 1),
          total_runs_completed: Number(updatedPartner.total_runs_completed ?? 0),
          endorsement_counts: updatedPartner.endorsement_counts ?? {},
        }
      : null,
    reputation_awarded: reputationDelta,
  };
}

export async function getRunSummary(userId: string, inviteId: string) {
  const invite = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
  if (!invite) {
    throw createHttpError('Rendezvous invite not found', 404);
  }
  if (invite.sender_id !== userId && invite.receiver_id !== userId) {
    throw createHttpError('Only participants can view this run summary', 403);
  }

  const partnerId = invite.sender_id === userId ? invite.receiver_id : invite.sender_id;

  const [participants, reviews, myVoucherDoc, nearbyCafeMatch] = await Promise.all([
    usersCollection()
      .find(
        { id: { $in: [userId, partnerId] } },
        {
          projection: {
            _id: 0,
            id: 1,
            name: 1,
            avatar_url: 1,
            pace_min_per_km: 1,
            streak_count: 1,
            reputation_score: 1,
            total_runs_completed: 1,
            endorsement_counts: 1,
          },
        }
      )
      .toArray(),
    runReviewsCollection().find({ invite_id: inviteId }, { projection: { _id: 0 } }).toArray(),
    vouchersCollection().findOne({ invite_id: inviteId, user_id: userId }, { projection: { _id: 0 } }),
    findNearestPartnerCafe(invite.meeting_lat, invite.meeting_lng, 2.0),
  ]);

  const me = participants.find((p) => p.id === userId) || null;
  const partner = participants.find((p) => p.id === partnerId) || null;
  const myReview = reviews.find((r) => r.reviewer_id === userId) || null;
  const partnerReview = reviews.find((r) => r.reviewer_id === partnerId) || null;

  return {
    invite: {
      id: invite.id,
      sender_id: invite.sender_id,
      receiver_id: invite.receiver_id,
      run_mode: invite.run_mode,
      target_date: invite.target_date,
      target_time: invite.target_time,
      meeting_spot_name: invite.meeting_spot_name,
      meeting_lat: Number(invite.meeting_lat),
      meeting_lng: Number(invite.meeting_lng),
      planned_distance_km: Number(invite.planned_distance_km),
      post_run_plan: invite.post_run_plan,
      route_id: invite.route_id,
      status: invite.status,
    },
    me: me
      ? {
          id: me.id,
          name: me.name,
          avatar_url: me.avatar_url,
          pace_min_per_km: Number(me.pace_min_per_km),
          streak_count: Number(me.streak_count ?? 1),
          reputation_score: Number(me.reputation_score ?? 100),
          total_runs_completed: Number(me.total_runs_completed ?? 0),
        }
      : null,
    partner: partner
      ? {
          id: partner.id,
          name: partner.name,
          avatar_url: partner.avatar_url,
          pace_min_per_km: Number(partner.pace_min_per_km),
          streak_count: Number(partner.streak_count ?? 1),
          reputation_score: Number(partner.reputation_score ?? 100),
          total_runs_completed: Number(partner.total_runs_completed ?? 0),
          endorsement_counts: partner.endorsement_counts ?? {},
        }
      : null,
    my_review: myReview ? serializeReview(myReview) : null,
    partner_review: partnerReview ? serializeReview(partnerReview) : null,
    voucher: myVoucherDoc ? serializeVoucher(myVoucherDoc) : null,
    nearby_cafe: nearbyCafeMatch
      ? { ...nearbyCafeMatch.cafe, distance_km: nearbyCafeMatch.distanceKm }
      : null,
  };
}

export async function getUserVouchers(userId: string): Promise<SerializedVoucher[]> {
  const docs = await vouchersCollection()
    .find({ user_id: userId }, { projection: { _id: 0 } })
    .sort({ created_at: -1 })
    .toArray();
  return docs.map(serializeVoucher);
}

export async function redeemVoucher(userId: string, code: string): Promise<SerializedVoucher> {
  const normalizedCode = code.trim().toUpperCase();
  const existing = await vouchersCollection().findOne(
    { code: normalizedCode },
    { projection: { _id: 0 } }
  );

  if (!existing) {
    throw createHttpError('Voucher not found', 404);
  }
  if (existing.user_id !== userId) {
    throw createHttpError('You do not own this voucher', 403);
  }
  if (existing.redeemed) {
    return serializeVoucher(existing);
  }
  if (existing.expires_at.getTime() < Date.now()) {
    throw createHttpError('Voucher has expired', 400);
  }

  const updated = await vouchersCollection().findOneAndUpdate(
    { code: normalizedCode, user_id: userId },
    { $set: { redeemed: true, redeemed_at: new Date() } },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) throw createHttpError('Voucher not found', 404);
  return serializeVoucher(updated);
}

export async function getPartnerCafes(
  lat?: number,
  lng?: number,
  radiusKm = 10
): Promise<CafeWithDistance[]> {
  const cafes = await cafePartnersCollection()
    .find({ active: true }, { projection: { _id: 0 } })
    .toArray();

  if (lat === undefined || lng === undefined || Number.isNaN(lat) || Number.isNaN(lng)) {
    return cafes;
  }

  return cafes
    .map((cafe) => ({
      ...cafe,
      distance_km: haversineDistanceKm(lat, lng, cafe.lat, cafe.lng),
    }))
    .filter((cafe) => cafe.distance_km <= radiusKm)
    .sort((a, b) => a.distance_km - b.distance_km);
}
