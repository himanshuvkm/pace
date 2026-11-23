import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { createInvite, getInvites, updateInviteStatus } from '../services/invites.service';

export const invitesRouter = Router();

invitesRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const {
    receiver_id,
    run_mode,
    target_date,
    target_time,
    meeting_spot_name,
    meeting_lat,
    meeting_lng,
    planned_distance_km,
    post_run_plan,
    route_id,
  } = req.body || {};

  if (!receiver_id || typeof receiver_id !== 'string') {
    res.status(400).json({ error: 'Receiver ID is required' });
    return;
  }
  if (!target_date || !target_time || !meeting_spot_name) {
    res.status(400).json({ error: 'Target date, time, and meeting spot name are required' });
    return;
  }

  try {
    const invite = await createInvite(req.userId!, {
      receiver_id,
      run_mode: run_mode || 'pace_partner',
      target_date,
      target_time,
      meeting_spot_name,
      meeting_lat: Number(meeting_lat) || 28.6139,
      meeting_lng: Number(meeting_lng) || 77.2090,
      planned_distance_km: Number(planned_distance_km) || 5.0,
      post_run_plan: post_run_plan ? String(post_run_plan) : undefined,
      route_id: route_id ? String(route_id) : undefined,
    });
    res.status(201).json({ invite });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not create invite' });
  }
});

invitesRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const filter = (req.query.filter as any) || 'all';
    const invites = await getInvites(req.userId!, filter);
    res.status(200).json({ invites });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch invites' });
  }
});

invitesRouter.patch('/:id/status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body || {};
  if (!status || !['accepted', 'declined', 'completed', 'arrived_at_spot'].includes(status)) {
    res.status(400).json({ error: 'Valid status (accepted, declined, completed, arrived_at_spot) is required' });
    return;
  }

  try {
    const inviteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const invite = await updateInviteStatus(req.userId!, inviteId, status);
    res.status(200).json({ invite });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not update invite status' });
  }
});

invitesRouter.post('/:id/arrive', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const inviteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const invite = await updateInviteStatus(req.userId!, inviteId, 'arrived_at_spot');
    res.status(200).json({ invite });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not record arrival' });
  }
});
