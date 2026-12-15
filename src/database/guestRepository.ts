
import { createHash, randomBytes } from "crypto";
import { pool } from "../config/database";


export async function createGuestSession() {
  // สร้าง Token แบบสุ่มที่คาดเดาได้ยาก
  const token = randomBytes(32).toString("hex");

  // เก็บเฉพาะ Hash ลง Database
  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // กำหนดอายุ Session 12 ชั่วโมง
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);

    const sessionResult = await client.query(
      `INSERT INTO guest_sessions (token_hash, expires_at)
       VALUES ($1, $2)
       RETURNING id`,
      [tokenHash, expiresAt]
    );

    const sessionId = sessionResult.rows[0].id;

    // สร้างห้องแชทประจำ Session
    const roomResult = await client.query(
      `INSERT INTO chat_rooms (guest_session_id)
       VALUES ($1)
       RETURNING id`,
      [sessionId]
    );

    await client.query("COMMIT");

    return {
      token,
      sessionId,
      roomId: roomResult.rows[0].id,
      expiresAt,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findGuestSession(token: string) {
  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const result = await pool.query(
    `SELECT
       gs.id AS session_id,
       gs.expires_at,
       cr.id AS room_id
     FROM guest_sessions gs
     JOIN chat_rooms cr
       ON cr.guest_session_id = gs.id
     WHERE gs.token_hash = $1
       AND gs.expires_at > NOW()
     ORDER BY cr.created_at DESC
     LIMIT 1`,
    [tokenHash]
  );

  return result.rows[0] ?? null;
}
