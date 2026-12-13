import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  getPartnerCafes,
  getRunSummary,
  getUserVouchers,
  redeemVoucher,
  submitRunReview,
} from '../services/runs.service';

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

runsRouter.get('/cafes', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
    const radius = req.query.radius !== undefined ? Number(req.query.radius) : 10;
    const cafes = await getPartnerCafes(lat, lng, radius);
    res.status(200).json({ cafes });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch cafes' });
  }
});

runsRouter.get('/:inviteId/summary', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
    const summary = await getRunSummary(req.userId!, inviteId);
    res.status(200).json(summary);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch run summary' });
  }
});

runsRouter.post('/:inviteId/review', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { pace_accuracy, endorsements, notes } = req.body || {};
  if (!pace_accuracy || typeof pace_accuracy !== 'string') {
    res.status(400).json({ error: 'pace_accuracy is required' });
    return;
  }

  try {
    const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
    const result = await submitRunReview(req.userId!, inviteId, {
      pace_accuracy: pace_accuracy as 'faster' | 'spot_on' | 'slower',
      endorsements: Array.isArray(endorsements) ? endorsements : [],
      notes: typeof notes === 'string' ? notes : undefined,
    });
    res.status(201).json(result);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not submit run review' });
  }
});
