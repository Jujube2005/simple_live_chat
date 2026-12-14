
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cookieParser from "cookie-parser";

import {
  createGuestSession,
  findGuestSession,
} from "./database/guestRepository";

console.log("SERVER.TS IS RUNNING");

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const PORT = 3000;
const GUEST_COOKIE = "guest_session";
const SESSION_MAX_AGE = 12 * 60 * 60 * 1000;

app.use(express.json());
app.use(cookieParser());
app.use(express.static("public"));

// อ่านค่าจาก Cookie
function getCookieValue(
  cookieHeader: string | undefined,
  name: string
): string | null {
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");

  for (const item of cookies) {
    const separatorIndex = item.indexOf("=");

    if (separatorIndex === -1) continue;

    const key = item.slice(0, separatorIndex).trim();
    const value = item.slice(separatorIndex + 1).trim();

    if (key === name) {
      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }

  return null;
}

// สร้างหรือค้นหา Guest Session
app.get("/api/guest-session", async (req, res) => {
  try {
    const token = req.cookies[GUEST_COOKIE];

    if (typeof token === "string") {
      const session = await findGuestSession(token);

      if (session) {
        res.setHeader("Cache-Control", "no-store");

        return res.json({
          roomId: session.room_id,
        });
      }
    }

    const guest = await createGuestSession();

    res.cookie(GUEST_COOKIE, guest.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });

    res.setHeader("Cache-Control", "no-store");

    return res.status(201).json({
      roomId: guest.roomId,
    });
  } catch (error) {
    console.error("Guest session error:", error);

    return res.status(500).json({
      error: "Unable to create guest session",
    });
  }
});

// ตรวจสอบ Guest Token ก่อนอนุญาตให้เชื่อมต่อ Socket.IO
io.use(async (socket, next) => {
  try {
    const cookieHeader = socket.handshake.headers.cookie;

    const token = getCookieValue(
      cookieHeader,
      GUEST_COOKIE
    );

    if (!token) {
      return next(new Error("Unauthorized"));
    }

    const session = await findGuestSession(token);

    if (!session) {
      return next(new Error("Invalid or expired session"));
    }

    // กำหนดข้อมูลจาก Database เท่านั้น
    socket.data.role = "guest";
    socket.data.sessionId = session.session_id;
    socket.data.roomId = session.room_id;

    next();
  } catch (error) {
    console.error("Socket authentication error:", error);
    next(new Error("Authentication failed"));
  }
});

// ระบบแชทแยกห้อง
io.on("connection", (socket) => {
  const roomId = socket.data.roomId;

  console.log(
    `Guest connected: ${socket.id}, Room: ${roomId}`
  );

  // เข้าห้องตาม Room ID ที่ Server ตรวจสอบแล้ว
  socket.join(roomId);

  socket.on("chat-message", (message: string) => {
    if (typeof message !== "string") return;

    const cleanMessage = message.trim();

    if (!cleanMessage || cleanMessage.length > 2000) {
      return;
    }

    // ส่งเฉพาะสมาชิกในห้องของลูกค้าคนนี้
    io.to(roomId).emit("chat-message", {
      sender: "Customer",
      text: cleanMessage,
      time: new Date().toLocaleTimeString("th-TH"),
    });
  });

  socket.on("disconnect", () => {
    console.log(`Guest disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
