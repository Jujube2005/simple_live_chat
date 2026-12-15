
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
  getAllChatRooms
} from "./database/chatRepository";

import {
  findAdminByUsername,
  verifyAdminPassword,
} from "./database/adminRepository";

import { sessionMiddleware } from "./config/session";

console.log("SERVER.TS IS RUNNING");

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const PORT = 3000;
const GUEST_COOKIE = "guest_session";
const SESSION_MAX_AGE = 12 * 60 * 60 * 1000;

app.use(express.json());
app.use(cookieParser());
app.use(sessionMiddleware);
app.use(express.static("public"));

// Get cookie value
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

// Admin login
app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Username and password are required",
      });
    }

    const admin = await findAdminByUsername(username.trim());

    if (!admin) {
      return res.status(401).json({
        error: "Invalid username or password",
      });
    }

    const passwordValid = await verifyAdminPassword(
      password,
      admin.password_hash
    );

    if (!passwordValid) {
      return res.status(401).json({
        error: "Invalid username or password",
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error("Session regeneration error:", error);

        return res.status(500).json({
          error: "Unable to create admin session",
        });
      }

      req.session.adminId = admin.id;

      req.session.save((saveError) => {
        if (saveError) {
          console.error("Session save error:", saveError);

          return res.status(500).json({
            error: "Unable to save admin session",
          });
        }

        return res.json({
          message: "Login successful",
          admin: {
            id: admin.id,
            username: admin.username,
          },
        });
      });
    });

  } catch (error) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      error: "Login failed",
    });
  }
});

// Check admin login status

app.get("/api/admin/chat-rooms", async (req, res) => {
  try {
    if (!req.session.adminId) {
      res.status(401).json({
        message: "Unauthorized"
      });
      return;
    }

    const rooms = await getAllChatRooms();

    res.json({
      rooms
    });
  } catch (error) {
    console.error("Failed to get chat rooms:", error);

    res.status(500).json({
      message: "Failed to get chat rooms"
    });
  }
});


app.get("/api/admin/me", (req, res) => {
  if (!req.session.adminId) {
    return res.status(401).json({
      authenticated: false,
      message: "Unauthorized",
    });
  }

  return res.json({
    authenticated: true,
    adminId: req.session.adminId,
  });
});



// Admin logout
app.post("/api/admin/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error);

      return res.status(500).json({
        error: "Logout failed",
      });
    }

    res.clearCookie("connect.sid");

    return res.json({
      message: "Logout successful",
    });
  });
});

// Guest session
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

// Guest chat history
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

// Socket.IO guest authentication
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
