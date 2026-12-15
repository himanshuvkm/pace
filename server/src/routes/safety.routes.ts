import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  acknowledgeSafetyTimer,
  cancelSafetyTimer,
  getActiveSafetyTimer,
  startSafetyTimer,
} from '../services/safety.service';

export const safetyRouter = Router();

safetyRouter.get('/timers/active', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timer = await getActiveSafetyTimer(req.userId!);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch safety timer' });
  }
});

safetyRouter.post('/timers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const {
    invite_id,
    partner_name,
    meeting_spot,
    duration_minutes,
    grace_minutes,
    emergency_contact,
    lat,
    lng,
  } = req.body || {};

  if (duration_minutes === undefined || typeof Number(duration_minutes) !== 'number') {
    res.status(400).json({ error: 'duration_minutes is required' });
    return;
  }

  try {
    const timer = await startSafetyTimer(req.userId!, {
      invite_id: invite_id ? String(invite_id) : null,
      partner_name: partner_name ? String(partner_name) : undefined,
      meeting_spot: meeting_spot ? String(meeting_spot) : undefined,
      duration_minutes: Number(duration_minutes),
      grace_minutes: grace_minutes !== undefined ? Number(grace_minutes) : 30,
      emergency_contact: emergency_contact ? String(emergency_contact) : undefined,
      lat: lat !== undefined ? Number(lat) : undefined,
      lng: lng !== undefined ? Number(lng) : undefined,
    });
    res.status(201).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not start safety timer' });
  }
});

safetyRouter.post('/timers/:id/acknowledge', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const timer = await acknowledgeSafetyTimer(req.userId!, timerId);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not acknowledge safety timer' });
  }
});

safetyRouter.post('/timers/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const timer = await cancelSafetyTimer(req.userId!, timerId);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not cancel safety timer' });
  }
});
