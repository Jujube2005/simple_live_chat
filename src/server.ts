
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

console.log("SERVER.TS IS RUNNING");

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const PORT = 3000;

app.use(express.static("public"));

io.on("connection", (socket) => {
  console.log(`User connected: ${socket.id}`);

  socket.on("join-chat", () => {
    socket.join("demo-room");
    console.log(`${socket.id} joined demo-room`);
  });

  socket.on("chat-message", (message: string) => {
    if (typeof message !== "string") return;

    const cleanMessage = message.trim();

    if (!cleanMessage || cleanMessage.length > 1000) {
      return;
    }

    io.to("demo-room").emit("chat-message", {
      text: cleanMessage,
      time: new Date().toLocaleTimeString("th-TH"),
    });
  });

  socket.on("disconnect", () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
