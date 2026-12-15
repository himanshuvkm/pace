import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getChatMessages, sendChatMessage } from '../services/chats.service';
import { broadcastToRoom } from '../ws';
import { validateBody } from '../middleware/validate.middleware';
import { sendMessageSchema } from '../schemas/api.schemas';

export const chatsRouter = Router();

chatsRouter.get('/:inviteId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
    const messages = await getChatMessages(req.userId!, inviteId);
    res.status(200).json({ messages });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not load messages' });
  }
});

chatsRouter.post(
  '/:inviteId',
  requireAuth,
  validateBody(sendMessageSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { content } = req.body;
    try {
      const inviteId = Array.isArray(req.params.inviteId) ? req.params.inviteId[0] : req.params.inviteId;
      const message = await sendChatMessage(req.userId!, inviteId, content);
      broadcastToRoom(inviteId, { type: 'new_message', message });
      res.status(201).json({ message });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not send message' });
    }
  }
);
