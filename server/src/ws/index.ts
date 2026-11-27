import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyToken } from '../services/auth.service';
import { invitesCollection, usersCollection } from '../db';
import { sendChatMessage } from '../services/chats.service';

interface AuthenticatedSocket extends WebSocket {
  userId?: string;
  userName?: string;
  inviteId?: string;
  isAlive?: boolean;
}

const rooms = new Map<string, Set<AuthenticatedSocket>>();

export function setupWebSocketServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws: AuthenticatedSocket, req: http.IncomingMessage) => {
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    try {
      const url = new URL(req.url || '', 'http://localhost');
      const token = url.searchParams.get('token');
      const inviteId = url.searchParams.get('inviteId');

      if (!token || !inviteId) {
        ws.close(4401, 'Token and inviteId required in query');
        return;
      }

      // 1. Verify JWT
      let userId: string;
      try {
        const decoded = verifyToken(token);
        userId = decoded.userId;
      } catch {
        ws.close(4401, 'Invalid or expired JWT token');
        return;
      }

      // 2. Verify authorization for invite
      const invite = await invitesCollection().findOne({ id: inviteId }, { projection: { _id: 0 } });
      if (!invite) {
        ws.close(4404, 'Invite not found');
        return;
      }

      if (invite.sender_id !== userId && invite.receiver_id !== userId) {
        ws.close(4403, 'Unauthorized for this invite room');
        return;
      }

      if (invite.status !== 'accepted' && invite.status !== 'arrived_at_spot' && invite.status !== 'completed') {
        ws.close(4400, 'Chat is locked until invite is accepted');
        return;
      }

      // 3. Get user name
      const user = await usersCollection().findOne({ id: userId }, { projection: { _id: 0, name: 1 } });
      const userName = user?.name || 'Runner';

      ws.userId = userId;
      ws.userName = userName;
      ws.inviteId = inviteId;

      // 4. Join room
      if (!rooms.has(inviteId)) {
        rooms.set(inviteId, new Set());
      }
      rooms.get(inviteId)!.add(ws);

      // Ack connection
      ws.send(JSON.stringify({ type: 'connected', userId, inviteId }));

      // Handle client messages
      ws.on('message', async (data: Buffer | string) => {
        try {
          const payload = JSON.parse(data.toString());
          if (!payload || typeof payload !== 'object') return;

          switch (payload.type) {
            case 'send_message': {
              const content = typeof payload.content === 'string' ? payload.content.trim() : '';
              if (!content) return;

              const message = await sendChatMessage(userId, inviteId, content);
              broadcastToRoom(inviteId, {
                type: 'new_message',
                message,
                tempId: payload.tempId,
              });
              break;
            }

            case 'typing': {
              const isTyping = Boolean(payload.isTyping);
              broadcastToRoom(
                inviteId,
                {
                  type: 'user_typing',
                  userId,
                  name: userName,
                  isTyping,
                },
                ws // exclude sender
              );
              break;
            }

            case 'read_receipt': {
              broadcastToRoom(
                inviteId,
                {
                  type: 'messages_read',
                  userId,
                  readAt: new Date().toISOString(),
                },
                ws // exclude sender
              );
              break;
            }

            case 'share_location': {
              const lat = Number(payload.lat);
              const lng = Number(payload.lng);
              if (isNaN(lat) || isNaN(lng)) return;

              const content = `📍 Live GPS Location: https://maps.google.com/?q=${lat},${lng}`;
              const message = await sendChatMessage(userId, inviteId, content);
              broadcastToRoom(inviteId, {
                type: 'new_message',
                message,
                tempId: payload.tempId,
              });
              break;
            }

            default:
              break;
          }
        } catch (err: any) {
          ws.send(JSON.stringify({ type: 'error', error: err.message || 'Error processing message' }));
        }
      });

      ws.on('close', () => {
        const clientSet = rooms.get(inviteId);
        if (clientSet) {
          clientSet.delete(ws);
          if (clientSet.size === 0) {
            rooms.delete(inviteId);
          }
        }
      });
    } catch {
      ws.close(4500, 'Server connection error');
    }
  });

  // Keep-alive ping interval
  const pingInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      const socket = client as AuthenticatedSocket;
      if (socket.isAlive === false) {
        socket.terminate();
        return;
      }
      socket.isAlive = false;
      socket.ping();
    });
  }, 30000);
  pingInterval.unref?.();

  server.on('close', () => {
    clearInterval(pingInterval);
    wss.close();
  });

  wss.on('close', () => {
    clearInterval(pingInterval);
  });

  return wss;
}

export function broadcastToRoom(
  inviteId: string,
  event: Record<string, any>,
  excludeSocket?: WebSocket
): void {
  const clientSet = rooms.get(inviteId);
  if (!clientSet) return;

  const serialized = JSON.stringify(event);
  clientSet.forEach((client) => {
    if (client !== excludeSocket && client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  });
}
