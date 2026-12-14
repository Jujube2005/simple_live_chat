import { pool } from "./config/database";
import { getRoomMessages } from "./database/chatRepository";

async function testRepository() {
  try {
    // ตรวจสอบว่ามีห้องแชทในฐานข้อมูลหรือไม่
    const rooms = await pool.query(
      "SELECT id FROM chat_rooms ORDER BY created_at DESC LIMIT 5"
    );

    console.log("Chat rooms:", rooms.rows);

    // ถ้ามีห้องแชท ให้ทดลองดึงข้อความ
    if (rooms.rows.length > 0) {
      const roomId = rooms.rows[0].id;

      const messages = await getRoomMessages(roomId);

      console.log("Messages:", messages);
    } else {
      console.log("No chat rooms found yet.");
    }
  } catch (error) {
    console.error("Repository test failed:", error);
  } finally {
    await pool.end();
  }
}

testRepository();