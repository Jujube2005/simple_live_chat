
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cookieParser from "cookie-parser";

import {
  createGuestSession,
  findGuestSession,
} from "./database/guestRepository";

import {
  saveGuestMessage,
  getRoomMessages,
} from "./database/chatRepository";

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

// Create or reuse guest session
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

// Get chat history for authenticated guest
app.get("/api/chat-history", async (req, res) => {
  try {
    const token = req.cookies[GUEST_COOKIE];

    if (typeof token !== "string") {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const session = await findGuestSession(token);

    if (!session) {
      return res.status(401).json({
        error: "Invalid or expired session",
      });
    }

    const messages = await getRoomMessages(session.room_id);

    res.setHeader("Cache-Control", "no-store");

    return res.json({
      roomId: session.room_id,
      messages,
    });

  } catch (error) {
    console.error("Chat history error:", error);

    return res.status(500).json({
      error: "Unable to load chat history",
    });
  }
});

// Authenticate Socket.IO using guest cookie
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

    socket.data.role = "guest";
    socket.data.sessionId = session.session_id;
    socket.data.roomId = session.room_id;

    next();

  } catch (error) {
    console.error("Socket authentication error:", error);
    next(new Error("Authentication failed"));
  }
});

// Socket.IO connection
io.on("connection", (socket) => {
  const roomId = socket.data.roomId;
  const sessionId = socket.data.sessionId;

  console.log(
    `Guest connected: ${socket.id}, Room: ${roomId}`
  );

  socket.join(roomId);

  socket.on("chat-message", async (message: string) => {
    if (typeof message !== "string") return;

    const cleanMessage = message.trim();

    if (!cleanMessage || cleanMessage.length > 2000) {
      return;
    }

    try {
      const savedMessage = await saveGuestMessage(
        roomId,
        sessionId,
        cleanMessage
      );

      io.to(roomId).emit("chat-message", {
        sender: "Customer",
        text: savedMessage.message,
        time: new Date(
          savedMessage.created_at
        ).toLocaleTimeString("th-TH"),
      });

      console.log("Message saved:", savedMessage.id);

    } catch (error) {
      console.error("Message save failed:", error);
    }
  });

  socket.on("disconnect", () => {
    console.log(`Guest disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
