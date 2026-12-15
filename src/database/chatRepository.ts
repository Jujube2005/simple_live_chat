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


export interface ChatRoom {
  id: string;
  status: "open" | "closed";
  created_at: Date;
  updated_at: Date;
  guest_session_id: string;
  last_message: string | null;
  last_message_at: Date | null;
}

export async function getAllChatRooms(): Promise<ChatRoom[]> {
  const result = await pool.query<ChatRoom>(
    `SELECT
       cr.id,
       cr.status,
       cr.created_at,
       cr.updated_at,
       cr.guest_session_id,
       (
         SELECT m.message
         FROM messages m
         WHERE m.room_id = cr.id
         ORDER BY m.created_at DESC
         LIMIT 1
       ) AS last_message,
       (
         SELECT m.created_at
         FROM messages m
         WHERE m.room_id = cr.id
         ORDER BY m.created_at DESC
         LIMIT 1
       ) AS last_message_at
     FROM chat_rooms cr
     ORDER BY cr.updated_at DESC`
  );

  return result.rows;
}


export async function saveAdminMessage(
  roomId: string,
  adminId: string,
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
     VALUES ($1, 'admin', NULL, $2, $3)
     RETURNING id, room_id, sender_type, message, created_at`,
    [roomId, adminId, message]
  );

  return result.rows[0];
}


export async function chatRoomExists(
  roomId: string
): Promise<boolean> {
  const result = await pool.query(
    `SELECT id
     FROM chat_rooms
     WHERE id = $1
     LIMIT 1`,
    [roomId]
  );

  return result.rowCount !== null && result.rowCount > 0;
}
