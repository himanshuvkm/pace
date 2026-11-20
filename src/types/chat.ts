export interface ChatMessage {
  id: string;
  invite_id: string;
  sender_id: string;
  content: string;
  sent_at: string;
  sender_name?: string;
  sender_avatar?: string | null;
}
