import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { createInvite, getInvites, updateInviteStatus } from '../services/invites.service';
import { validateBody, validateQuery } from '../middleware/validate.middleware';
import {
  createInviteSchema,
  invitesFilterQuerySchema,
  updateInviteStatusSchema,
} from '../schemas/api.schemas';

export const invitesRouter = Router();

invitesRouter.post(
  '/',
  requireAuth,
  validateBody(createInviteSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const {
      receiver_id,
      run_mode,
      target_date,
      target_time,
      meeting_spot_name,
      meeting_lat,
      meeting_lng,
      planned_distance_km,
      message,
      post_run_plan,
      route_id,
    } = req.body;

    try {
      const invite = await createInvite(req.userId!, {
        receiver_id,
        run_mode,
        target_date,
        target_time,
        meeting_spot_name,
        meeting_lat,
        meeting_lng,
        planned_distance_km,
        message,
        post_run_plan: post_run_plan || undefined,
        route_id: route_id || undefined,
      });
      res.status(201).json({ invite });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not create invite' });
    }
  }
);

invitesRouter.get(
  '/',
  requireAuth,
  validateQuery(invitesFilterQuerySchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const query = (req as AuthenticatedRequest & {
        validatedQuery?: { filter: 'incoming' | 'outgoing' | 'all' };
      }).validatedQuery!;
      const invites = await getInvites(req.userId!, query.filter);
      res.status(200).json({ invites });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not fetch invites' });
    }
  }
);

invitesRouter.patch(
  '/:id/status',
  requireAuth,
  validateBody(updateInviteStatusSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { status } = req.body;
    try {
      const inviteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const invite = await updateInviteStatus(req.userId!, inviteId, status);
      res.status(200).json({ invite });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not update invite status' });
    }
  }
);

invitesRouter.post('/:id/arrive', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const inviteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const invite = await updateInviteStatus(req.userId!, inviteId, 'arrived_at_spot');
    res.status(200).json({ invite });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not record arrival' });
  }
});
