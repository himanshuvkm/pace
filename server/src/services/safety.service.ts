import crypto from 'crypto';
import { safetyTimersCollection, usersCollection, type SafetyTimerDoc } from '../db';
import { sendPushNotification } from './notifications.service';

export interface StartSafetyTimerInput {
  invite_id?: string | null;
  partner_name?: string;
  meeting_spot?: string;
  duration_minutes: number;
  grace_minutes?: number;
  emergency_contact?: string;
  lat?: number;
  lng?: number;
}

export interface SerializedSafetyTimer {
  id: string;
  user_id: string;
  invite_id: string | null;
  partner_name: string;
  meeting_spot: string;
  duration_minutes: number;
  grace_minutes: number;
  emergency_contact: string;
  last_lat: number;
  last_lng: number;
  status: SafetyTimerDoc['status'];
  expires_at: string;
  grace_expires_at: string;
  alerted_at: string | null;
  acknowledged_at: string | null;
  dispatched_at: string | null;
  dispatch_payload: string | null;
  dispatch_failed: boolean;
  created_at: string;
  updated_at: string;
}

function createHttpError(message: string, status: number): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

export function serializeSafetyTimer(doc: SafetyTimerDoc): SerializedSafetyTimer {
  return {
    id: doc.id,
    user_id: doc.user_id,
    invite_id: doc.invite_id,
    partner_name: doc.partner_name,
    meeting_spot: doc.meeting_spot,
    duration_minutes: Number(doc.duration_minutes),
    grace_minutes: Number(doc.grace_minutes),
    emergency_contact: doc.emergency_contact,
    last_lat: Number(doc.last_lat),
    last_lng: Number(doc.last_lng),
    status: doc.status,
    expires_at: doc.expires_at.toISOString(),
    grace_expires_at: doc.grace_expires_at.toISOString(),
    alerted_at: doc.alerted_at ? doc.alerted_at.toISOString() : null,
    acknowledged_at: doc.acknowledged_at ? doc.acknowledged_at.toISOString() : null,
    dispatched_at: doc.dispatched_at ? doc.dispatched_at.toISOString() : null,
    dispatch_payload: doc.dispatch_payload,
    dispatch_failed: Boolean(doc.dispatch_failed),
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

export function buildEmergencyDispatchMessage(
  timer: Pick<SafetyTimerDoc, 'partner_name' | 'meeting_spot' | 'last_lat' | 'last_lng' | 'emergency_contact' | 'duration_minutes'>,
  runnerName: string
): string {
  const mapsLink = `https://maps.google.com/?q=${timer.last_lat},${timer.last_lng}`;
  return [
    '🚨 RUNMATE AUTOMATED SAFETY DISPATCH 🚨',
    `Runner: ${runnerName}`,
    `Status: Unacknowledged Safety Timer (${timer.duration_minutes}m + grace period expired)`,
    `Partner: ${timer.partner_name}`,
    `Meeting Spot: ${timer.meeting_spot}`,
    `Last Known GPS: ${timer.last_lat.toFixed(5)}, ${timer.last_lng.toFixed(5)}`,
    `Map Link: ${mapsLink}`,
    `Emergency Contact: ${timer.emergency_contact || 'Not set'}`,
  ].join('\n');
}

export async function startSafetyTimer(
  userId: string,
  input: StartSafetyTimerInput
): Promise<SerializedSafetyTimer> {
  const durationMinutes = Number(input.duration_minutes);
  const graceMinutes = input.grace_minutes !== undefined ? Number(input.grace_minutes) : 30;

  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 480) {
    throw createHttpError('duration_minutes must be between 1 and 480', 400);
  }
  if (!Number.isFinite(graceMinutes) || graceMinutes < 1 || graceMinutes > 120) {
    throw createHttpError('grace_minutes must be between 1 and 120', 400);
  }

  const user = await usersCollection().findOne(
    { id: userId },
    { projection: { _id: 0, id: 1, name: 1, emergency_contact: 1, last_lat: 1, last_lng: 1 } }
  );
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const now = new Date();

  // Cancel any existing open safety timers for this runner
  await safetyTimersCollection().updateMany(
    { user_id: userId, status: { $in: ['active', 'alerted'] } },
    { $set: { status: 'cancelled', updated_at: now } }
  );

  const expiresAt = new Date(now.getTime() + durationMinutes * 60_000);
  const graceExpiresAt = new Date(expiresAt.getTime() + graceMinutes * 60_000);

  const doc: SafetyTimerDoc = {
    id: `saf_${crypto.randomUUID()}`,
    user_id: userId,
    invite_id: input.invite_id || null,
    partner_name: input.partner_name?.trim() || 'Run Partner',
    meeting_spot: input.meeting_spot?.trim() || 'RunMate Rendezvous',
    duration_minutes: durationMinutes,
    grace_minutes: graceMinutes,
    emergency_contact: input.emergency_contact?.trim() || user.emergency_contact || '',
    last_lat: input.lat !== undefined && Number.isFinite(input.lat) ? Number(input.lat) : Number(user.last_lat || 28.6139),
    last_lng: input.lng !== undefined && Number.isFinite(input.lng) ? Number(input.lng) : Number(user.last_lng || 77.2090),
    status: 'active',
    expires_at: expiresAt,
    grace_expires_at: graceExpiresAt,
    alerted_at: null,
    acknowledged_at: null,
    dispatched_at: null,
    dispatch_payload: null,
    created_at: now,
    updated_at: now,
  };

  await safetyTimersCollection().insertOne(doc);
  return serializeSafetyTimer(doc);
}

async function evaluateTimerTransition(doc: SafetyTimerDoc, now: Date): Promise<SafetyTimerDoc> {
  if (doc.status === 'active' && doc.expires_at <= now) {
    const updated = await safetyTimersCollection().findOneAndUpdate(
      { id: doc.id, status: 'active' },
      { $set: { status: 'alerted', alerted_at: now, updated_at: now } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (updated) {
      void sendPushNotification(updated.user_id, {
        title: 'Are you safe? 🚨',
        body: `Your ${updated.duration_minutes}m run timer ended. Tap "I'm Safe" within ${updated.grace_minutes} min to cancel the safety alert.`,
        data: { type: 'safety_check', timerId: updated.id, inviteId: updated.invite_id },
      });
      doc = updated;
    }
  }

  if (doc.status === 'alerted' && doc.grace_expires_at <= now && !doc.dispatch_failed &&
      (!doc.dispatch_retry_at || doc.dispatch_retry_at <= now)) {
    const user = await usersCollection().findOne(
      { id: doc.user_id },
      { projection: { _id: 0, name: 1 } }
    );
    const payload = buildEmergencyDispatchMessage(doc, user?.name || 'RunMate Runner');

    // Claim one attempt across polling clients and sweepers. Recover after a worker crash.
    const claim = await safetyTimersCollection().findOneAndUpdate(
      {
        id: doc.id,
        status: 'alerted',
        dispatch_failed: { $ne: true },
        $or: [{ dispatch_retry_at: { $exists: false } }, { dispatch_retry_at: { $lte: now } }],
      },
      {
        $set: { dispatch_payload: payload, dispatch_retry_at: new Date(now.getTime() + 30_000) },
        $inc: { dispatch_attempts: 1 },
      },
      { returnDocument: 'after' }
    );
    if (!claim) return doc;

    const webhook = process.env.SAFETY_DISPATCH_WEBHOOK_URL?.trim();
    const configured = webhook?.startsWith('https://') && Boolean(claim.emergency_contact.trim());
    let accepted = false;
    if (configured && webhook) {
      try {
        const response = await fetch(webhook, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': claim.id },
          body: JSON.stringify({
            timer_id: claim.id,
            user_id: claim.user_id,
            emergency_contact: claim.emergency_contact,
            message: payload,
            lat: claim.last_lat,
            lng: claim.last_lng,
          }),
        });
        accepted = response.ok;
      } catch {
        // Do not log the webhook URL, emergency contact or location.
      }
    }
    const failed = !accepted && (!configured || (claim.dispatch_attempts ?? 0) >= 3);
    if (!accepted) {
      console.error('[Safety] Webhook unconfirmed', claim.id, failed ? 'manual action required' : 'retry scheduled');
    }
    const result = await safetyTimersCollection().findOneAndUpdate(
      { id: claim.id, status: 'alerted', dispatch_attempts: claim.dispatch_attempts },
      { $set: {
        ...(accepted ? { status: 'dispatched' as const, dispatched_at: now } : {}),
        dispatch_failed: failed,
        updated_at: now,
      } },
      { returnDocument: 'after' }
    );
    if (result && (failed || accepted)) {
      void sendPushNotification(result.user_id, {
        title: accepted ? 'Safety alert accepted' : 'Safety alert unconfirmed',
        body: accepted
          ? 'The alert service accepted your message. Contact receipt is unconfirmed.'
          : 'Automatic delivery is unconfirmed. Contact your emergency contact directly.',
        data: { type: accepted ? 'safety_dispatched' : 'safety_failed', timerId: result.id, inviteId: result.invite_id },
      });
    }
    doc = result ?? doc;
  }

  return doc;
}

export async function getActiveSafetyTimer(userId: string): Promise<SerializedSafetyTimer | null> {
  const latest = await safetyTimersCollection().findOne(
    { user_id: userId, status: { $in: ['active', 'alerted'] } },
    { sort: { created_at: -1 }, projection: { _id: 0 } }
  );

  if (!latest) return null;

  const evaluated = await evaluateTimerTransition(latest, new Date());
  return serializeSafetyTimer(evaluated);
}

export async function acknowledgeSafetyTimer(
  userId: string,
  timerId: string
): Promise<SerializedSafetyTimer> {
  const now = new Date();
  const updated = await safetyTimersCollection().findOneAndUpdate(
    { id: timerId, user_id: userId, status: { $in: ['active', 'alerted'] } },
    {
      $set: {
        status: 'acknowledged',
        acknowledged_at: now,
        updated_at: now,
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) {
    throw createHttpError('Active safety timer not found', 404);
  }
  return serializeSafetyTimer(updated);
}

export async function cancelSafetyTimer(
  userId: string,
  timerId: string
): Promise<SerializedSafetyTimer> {
  const now = new Date();
  const updated = await safetyTimersCollection().findOneAndUpdate(
    { id: timerId, user_id: userId, status: { $in: ['active', 'alerted'] } },
    {
      $set: {
        status: 'cancelled',
        updated_at: now,
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) {
    throw createHttpError('Active safety timer not found', 404);
  }
  return serializeSafetyTimer(updated);
}

export async function completeSafetyTimersForInvite(inviteId: string): Promise<number> {
  const now = new Date();
  const result = await safetyTimersCollection().updateMany(
    { invite_id: inviteId, status: { $in: ['active', 'alerted'] } },
    { $set: { status: 'completed', updated_at: now } }
  );
  return result.modifiedCount;
}

export async function processOverdueSafetyTimers(now: Date = new Date()): Promise<{
  alertedCount: number;
  dispatchedCount: number;
  dispatchedTimers: SerializedSafetyTimer[];
}> {
  const openTimers = await safetyTimersCollection()
    .find(
      {
        status: { $in: ['active', 'alerted'] },
        dispatch_failed: { $ne: true },
        $or: [{ expires_at: { $lte: now } }, { grace_expires_at: { $lte: now } }],
      },
      { projection: { _id: 0 } }
    )
    .toArray();

  let alertedCount = 0;
  let dispatchedCount = 0;
  const dispatchedTimers: SerializedSafetyTimer[] = [];

  for (const timer of openTimers) {
    const prevStatus = timer.status;
    const next = await evaluateTimerTransition(timer, now);
    if (prevStatus === 'active' && (next.status === 'alerted' || next.status === 'dispatched')) {
      alertedCount += 1;
    }
    if (prevStatus !== 'dispatched' && next.status === 'dispatched') {
      dispatchedCount += 1;
      dispatchedTimers.push(serializeSafetyTimer(next));
    }
  }

  return { alertedCount, dispatchedCount, dispatchedTimers };
}

export function startSafetyTimerSweeper(intervalMs: number = 30_000): () => void {
  const handle = setInterval(() => {
    void processOverdueSafetyTimers().catch((err) => {
      console.error('[RunMate Safety Sweeper] Error processing overdue timers:', err);
    });
  }, intervalMs);
  if (typeof handle.unref === 'function') {
    handle.unref();
  }
  return () => clearInterval(handle);
}
