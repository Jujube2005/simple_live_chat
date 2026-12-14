
import { io } from "socket.io-client";

// รูปแบบข้อมูลข้อความ
interface ChatMessage {
  sender: string;
  text: string;
  time: string;
}

// เชื่อมต่อกับ Socket.IO Server
const socket = io();

// ดึง Element จาก HTML
const chatForm = document.querySelector<HTMLFormElement>("#chat-form");
const messageInput = document.querySelector<HTMLInputElement>("#message-input");
const messagesContainer = document.querySelector<HTMLDivElement>("#messages");

// ตรวจสอบว่า Element มีอยู่จริง
if (!chatForm || !messageInput || !messagesContainer) {
  throw new Error("Chat elements not found");
}

// ตรวจจับ Role ของผู้ใช้งาน
const role = document.body.dataset.role;

// เข้าร่วมห้องแชต
socket.on("connect", () => {
  console.log("Connected to server:", socket.id);
  socket.emit("join-chat", role);
});

// เมื่อกดปุ่มส่งข้อความ
chatForm.addEventListener("submit", (event: SubmitEvent) => {
  event.preventDefault();

  const message = messageInput.value.trim();

  if (!message) return;

  // ส่งข้อความไปยัง Server
  socket.emit("chat-message", message);

  messageInput.value = "";
});

// เมื่อได้รับข้อความจาก Server
socket.on("chat-message", (message: ChatMessage) => {
  const messageElement = document.createElement("div");
  messageElement.classList.add("message");

  if (message.sender.toLowerCase() === "customer") {
    messageElement.classList.add("customer");
  } else {
    messageElement.classList.add("admin");
  }

  const sender = document.createElement("strong");
  sender.textContent = message.sender;

  const content = document.createElement("span");
  content.textContent = message.text;

  const time = document.createElement("small");
  time.textContent = message.time;

  messageElement.appendChild(sender);
  messageElement.appendChild(content);
  messageElement.appendChild(time);

  messagesContainer.appendChild(messageElement);

  // เลื่อนลงไปยังข้อความล่าสุด
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
});
