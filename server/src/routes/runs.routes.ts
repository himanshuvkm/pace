import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  getPartnerCafes,
  getRunSummary,
  getUserVouchers,
  redeemVoucher,
  submitRunReview,
} from '../services/runs.service';
import { validateBody, validateQuery } from '../middleware/validate.middleware';
import { cafesQuerySchema, submitReviewSchema } from '../schemas/api.schemas';

export const runsRouter = Router();

runsRouter.get('/vouchers', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const vouchers = await getUserVouchers(req.userId!);
    res.status(200).json({ vouchers });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch vouchers' });
  }
});

runsRouter.post('/vouchers/:code/redeem', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const code = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
    const voucher = await redeemVoucher(req.userId!, code);
    res.status(200).json({ voucher });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not redeem voucher' });
  }
});

runsRouter.get(
  '/cafes',
  requireAuth,
  validateQuery(cafesQuerySchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const query = (req as AuthenticatedRequest & {
        validatedQuery?: { lat?: number; lng?: number; radius: number };
      }).validatedQuery!;
      const cafes = await getPartnerCafes(query.lat, query.lng, query.radius);
      res.status(200).json({ cafes });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not fetch cafes' });
    }
  }
);

runsRouter.get('/:inviteId/summary', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
    const summary = await getRunSummary(req.userId!, inviteId);
    res.status(200).json(summary);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch run summary' });
  }
});

runsRouter.post(
  '/:inviteId/review',
  requireAuth,
  validateBody(submitReviewSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
      const result = await submitRunReview(req.userId!, inviteId, req.body);
      res.status(201).json(result);
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not submit run review' });
    }
  }
);
