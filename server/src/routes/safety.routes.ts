import {z} from 'zod';
import {getDb,usersCollection} from '../db';
import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  acknowledgeSafetyTimer,
  cancelSafetyTimer,
  getActiveSafetyTimer,
  startSafetyTimer,
} from '../services/safety.service';
import { validateBody } from '../middleware/validate.middleware';
import { startSafetyTimerSchema } from '../schemas/api.schemas';

export const safetyRouter = Router();

safetyRouter.get('/timers/active', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timer = await getActiveSafetyTimer(req.userId!);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch safety timer' });
  }
});

safetyRouter.post(
  '/timers',
  requireAuth,
  validateBody(startSafetyTimerSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const timer = await startSafetyTimer(req.userId!, req.body);
      res.status(201).json({ timer });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not start safety timer' });
    }
  }
);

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

safetyRouter.post('/block',requireAuth,validateBody(z.object({
 target:z.string().trim().min(1).max(128),
 report:z.string().trim().max(500).optional(),
})),async(req:AuthenticatedRequest,res:Response)=>{
 const owner=req.userId!;
 const {target,report}=req.body;
 if(target===owner)return res.status(400).json({error:'Choose another runner'});
 try{
  const db=await getDb();
  if(!await usersCollection().findOne({id:target},{projection:{id:1}}))return res.status(404).json({error:'Runner unavailable'});
  await db.collection('runner_blocks').updateOne({owner,target},{$set:{owner,target,createdAt:new Date(),...(report?{report}: {})}},{upsert:true});
  return res.json({blocked:true});
 }catch{return res.status(500).json({error:'Could not save the block.'})}
});
