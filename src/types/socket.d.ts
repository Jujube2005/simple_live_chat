import "socket.io";
import "express-session";

declare module "socket.io" {
  interface SocketData {
    role: "guest" | "admin";
    sessionId?: string;
    roomId?: string;
    adminId?: string;
  }
}