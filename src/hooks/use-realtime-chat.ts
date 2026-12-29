import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/auth-context';
import { apiClient, getWsBaseUrl } from '@/api/client';
import { ChatMessage } from '@/types/chat';

function confirmMessage(messages: ChatMessage[], tempId: string, confirmed: ChatMessage) {
  if (messages.some(m => m.id === confirmed.id)) return messages.filter(m => m.id !== tempId);
  return messages.map(m => m.id === tempId ? confirmed : m);
}

interface UseRealtimeChatOptions {
  inviteId: string | undefined;
}

export interface TypingStatus {
  isTyping: boolean;
  name?: string;
}

export function useRealtimeChat({ inviteId }: UseRealtimeChatOptions) {
  const { user, token } = useAuth();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState<TypingStatus | null>(null);

  const userId = user?.id;
  const socketRef = useRef<WebSocket | null>(null);

  // Manage history and WebSocket lifecycle
  useEffect(() => {
    if (!inviteId || !token) return;
    let isMounted = true;
    let cancelled = false;

    async function loadHistory() {
      if (!inviteId) return;
      try {
        const res = await apiClient<{ messages: ChatMessage[] }>(`/api/chats/${inviteId}`);
        if (!cancelled) {
          // A WebSocket message or optimistic send can arrive before history.
          const history = res.messages ?? [];
          const ids = new Set(history.map(message => message.id));
          setMessages(current => [...history, ...current.filter(message =>
            message.invite_id === inviteId && !ids.has(message.id))]);
        }
      } catch {
        // Graceful fallback
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadHistory();

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (!isMounted) return;
      try {
        const wsBase = getWsBaseUrl();
        const wsUrl = `${wsBase}/ws?token=${encodeURIComponent(token!)}&inviteId=${encodeURIComponent(inviteId!)}`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          if (isMounted) setIsConnected(true);
        };

        ws.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(event.data);
            if (!data || typeof data !== 'object') return;

            if (data.type === 'new_message') {
              const newMsg: ChatMessage = data.message;
              const tempId: string | undefined = data.tempId;

              setMessages((prev) => {
                if (tempId && newMsg.sender_id === userId && prev.some((m) => m.id === tempId)) {
                  return confirmMessage(prev, tempId, newMsg);
                }
                if (prev.some((m) => m.id === newMsg.id)) {
                  return prev;
                }
                return [...prev, newMsg];
              });
            } else if (data.type === 'user_typing') {
              if (data.userId !== userId) {
                setPartnerTyping(data.isTyping ? { isTyping: true, name: data.name } : null);
              }
            }
          } catch {
            // Ignore parse errors
          }
        };

        ws.onclose = () => {
          if (isMounted) {
            setIsConnected(false);
            reconnectTimer = setTimeout(() => {
              connect();
            }, 3000);
          }
        };

        ws.onerror = () => {
          if (isMounted) {
            setIsConnected(false);
          }
        };

        socketRef.current = ws;
      } catch {
        if (isMounted) setIsConnected(false);
      }
    }

    connect();

    return () => {
      isMounted = false;
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        ws.close();
        socketRef.current = null;
      }
    };
  }, [inviteId, token, userId]);

  // Send message (WebSocket with optimistic update & REST fallback)
  const sendMessage = useCallback(
    async (content: string) => {
      const text = content.trim();
      if (!text || !inviteId) return;

      const tempId = `temp-${Date.now()}`;
      const optimisticMsg: ChatMessage = {
        id: tempId,
        invite_id: inviteId,
        sender_id: user?.id || '',
        content: text,
        sent_at: 'Just now',
        sender_name: user?.name,
      };

      setMessages((prev) => [...prev, optimisticMsg]);

      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'send_message',
            content: text,
            tempId,
          })
        );
        return;
      }

      try {
        const res = await apiClient<{ message: ChatMessage }>(`/api/chats/${inviteId}`, {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        });
        setMessages((prev) => confirmMessage(prev, tempId, res.message));
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      }
    },
    [inviteId, user]
  );

  // Emit typing indicator
  const sendTyping = useCallback((isTyping: boolean) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'typing', isTyping }));
    }
  }, []);

  // Emit live location snippet
  const sendShareLocation = useCallback(
    async (lat: number, lng: number) => {
      if (!inviteId) return;

      const content = `📍 Live GPS Location: https://maps.google.com/?q=${lat},${lng}`;
      const tempId = `temp-${Date.now()}`;
      const optimisticMsg: ChatMessage = {
        id: tempId,
        invite_id: inviteId,
        sender_id: user?.id || '',
        content,
        sent_at: 'Just now',
        sender_name: user?.name,
      };

      setMessages((prev) => [...prev, optimisticMsg]);

      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'share_location',
            lat,
            lng,
            tempId,
          })
        );
        return;
      }

      try {
        const res = await apiClient<{ message: ChatMessage }>(`/api/chats/${inviteId}`, {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        setMessages((prev) => confirmMessage(prev, tempId, res.message));
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      }
    },
    [inviteId, user]
  );

  // Mark read
  const markAsRead = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'read_receipt' }));
    }
  }, []);

  return {
    messages,
    loading,
    isConnected,
    partnerTyping,
    sendMessage,
    sendTyping,
    sendShareLocation,
    markAsRead,
  };
}
