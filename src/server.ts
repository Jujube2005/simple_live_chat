
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import type { Socket } from "socket.io";
import cookieParser from "cookie-parser";

import {
  createGuestSession,
  findGuestSession,
} from "./database/guestRepository";

import {
  saveGuestMessage,
  saveAdminMessage,
  getRoomMessages,
  getAllChatRooms,
  chatRoomExists
} from "./database/chatRepository";

import {
  findAdminByUsername,
  verifyAdminPassword,
} from "./database/adminRepository";

import { sessionMiddleware } from "./config/session";

import session from "express-session";

console.log("SERVER.TS IS RUNNING");

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:3000",
    credentials: true,
  },
});

const wrap = (middleware: express.RequestHandler) =>
  (socket: Socket, next: (err?: Error) => void): void => {
    const request = socket.request as express.Request;

    middleware(
      request,
      {} as express.Response,
      (err?: unknown) => {
        if (err) {
          return next(
            err instanceof Error ? err : new Error(String(err))
          );
        }

        next();
      }
    );
  };

io.use(wrap(sessionMiddleware));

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


app.get("/api/admin/chat-rooms/:roomId/messages", async (req, res) => {
  try {
    if (!req.session.adminId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const { roomId } = req.params;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(roomId)) {
      return res.status(400).json({
        message: "Invalid room ID",
      });
    }

    const exists = await chatRoomExists(roomId);

    if (!exists) {
      return res.status(404).json({
        message: "Chat room not found",
      });
    }

    const messages = await getRoomMessages(roomId);

    res.setHeader("Cache-Control", "no-store");

    return res.json({
      roomId,
      messages,
    });

  } catch (error) {
    console.error("Admin chat history error:", error);

    return res.status(500).json({
      message: "Unable to load chat history",
    });
  }
});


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


// Socket.IO authentication for Guest and Admin
io.use(async (socket, next) => {
  try {
    const request = socket.request as express.Request;

    // Check Admin Session first
    if (request.session?.adminId) {
      socket.data.role = "admin";
      socket.data.adminId = request.session.adminId;

      return next();
    }

    // Check Guest Session
    const cookieHeader = socket.handshake.headers.cookie;

    const token = getCookieValue(
      cookieHeader,
      GUEST_COOKIE
    );

    if (!token) {
      return next(new Error("Unauthorized"));
    }

    const guestSession = await findGuestSession(token);

    if (!guestSession) {
      return next(new Error("Invalid or expired session"));
    }

    socket.data.role = "guest";
    socket.data.sessionId = guestSession.session_id;
    socket.data.roomId = guestSession.room_id;

    return next();

  } catch (error) {
    console.error("Socket authentication error:", error);
    return next(new Error("Authentication failed"));
  }
});

// Socket.IO connection
io.on("connection", (socket) => {
  console.log(`Connected: ${socket.id}, Role: ${socket.data.role}`);

  // Guest automatically joins their own room
  if (socket.data.role === "guest") {
    const roomId = socket.data.roomId;
    socket.join(roomId);

    console.log(`Guest joined room: ${roomId}`);
  }

  // Admin selects a customer chat room
  socket.on("select-chat-room", async (roomId: string) => {
    if (socket.data.role !== "admin") return;
    if (typeof roomId !== "string") return;

    // Validate UUID format
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(roomId)) return;

    try {
      const exists = await chatRoomExists(roomId);

      if (!exists) {
        socket.emit("room-error", "ไม่พบห้องแชทนี้");
        return;
      }

      // Leave previously selected room
      if (socket.data.roomId) {
        socket.leave(socket.data.roomId);
      }

      socket.data.roomId = roomId;
      socket.join(roomId);

      socket.emit("room-selected", {
        roomId,
        message: "เข้าห้องแชทสำเร็จ"
      });

      console.log(`Admin ${socket.data.adminId} joined room: ${roomId}`);

    } catch (error) {
      console.error("Select room error:", error);
      socket.emit("room-error", "ไม่สามารถเข้าห้องแชทได้");
    }
  });

  // Handle messages from Guest and Admin
  socket.on("chat-message", async (message: string) => {
    if (typeof message !== "string") return;

    const cleanMessage = message.trim();

    if (!cleanMessage || cleanMessage.length > 2000) return;

    const roomId = socket.data.roomId;

    // Admin must select a room before sending
    if (!roomId) return;

    try {
      let savedMessage;

      if (socket.data.role === "guest") {
        savedMessage = await saveGuestMessage(
          roomId,
          socket.data.sessionId,
          cleanMessage
        );
      } else if (socket.data.role === "admin") {
        savedMessage = await saveAdminMessage(
          roomId,
          socket.data.adminId,
          cleanMessage
        );
      } else {
        return;
      }

      io.to(roomId).emit("chat-message", {
        sender: socket.data.role === "admin" ? "Admin" : "Customer",
        text: savedMessage.message,
        time: new Date(savedMessage.created_at).toLocaleTimeString("th-TH")
      });

      console.log("Message saved:", savedMessage.id);

    } catch (error) {
      console.error("Message save failed:", error);
    }
  });

  socket.on("disconnect", () => {
    console.log(`Disconnected: ${socket.id}, Role: ${socket.data.role}`);
  });
});


httpServer.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
