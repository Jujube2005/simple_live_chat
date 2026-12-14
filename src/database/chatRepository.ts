
import { pool } from "../config/database";

export interface ChatMessage {
  id: string;
  room_id: string;
  sender_type: "guest" | "admin";
  message: string;
  created_at: Date;
}

export async function getRoomMessages(
  roomId: string
): Promise<ChatMessage[]> {
  const result = await pool.query<ChatMessage>(
    `SELECT id, room_id, sender_type, message, created_at
     FROM messages
     WHERE room_id = $1
     ORDER BY created_at ASC`,
    [roomId]
  );

  return result.rows;
}

export async function saveGuestMessage(
  roomId: string,
  sessionId: string,
  message: string
): Promise<ChatMessage> {
  const result = await pool.query<ChatMessage>(
    `INSERT INTO messages (
       room_id,
       sender_type,
       guest_session_id,
       admin_id,
       message
     )
     VALUES ($1, 'guest', $2, NULL, $3)
     RETURNING id, room_id, sender_type, message, created_at`,
    [roomId, sessionId, message]
  );

  return result.rows[0];
}
