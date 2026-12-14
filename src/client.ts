
import { io, Socket } from "socket.io-client";

interface ChatMessage {
  sender: string;
  text: string;
  time: string;
}

interface GuestSessionResponse {
  roomId: string;
}

async function startChat(): Promise<void> {
  const chatForm =
    document.querySelector<HTMLFormElement>("#chat-form");

  const messageInput =
    document.querySelector<HTMLInputElement>("#message-input");

  const messagesContainer =
    document.querySelector<HTMLDivElement>("#messages");

  if (!chatForm || !messageInput || !messagesContainer) {
    throw new Error("Chat elements not found");
  }

  try {
    // 1. Request guest session before connecting Socket.IO
    const response = await fetch("/api/guest-session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Unable to get guest session");
    }

    const session: GuestSessionResponse = await response.json();

    console.log("Guest Room:", session.roomId);

    // 2. Connect Socket.IO after session is ready
    const socket: Socket = io({
      withCredentials: true,
    });

    socket.on("connect", () => {
      console.log("Connected:", socket.id);
    });

    socket.on("connect_error", (error) => {
      console.error("Socket connection failed:", error.message);
    });

    // 3. Send message
    chatForm.addEventListener("submit", (event: SubmitEvent) => {
      event.preventDefault();

      const message = messageInput.value.trim();

      if (!message || message.length > 2000) {
        return;
      }

      socket.emit("chat-message", message);
      messageInput.value = "";
    });

    // 4. Receive message
    socket.on("chat-message", (message: ChatMessage) => {
      const messageElement = document.createElement("div");
      messageElement.classList.add("message");

      const isMyMessage =
        message.sender.toLowerCase() === "customer";

      messageElement.classList.add(
        isMyMessage ? "my-message" : "other-message"
      );

      const sender = document.createElement("strong");
      sender.textContent = message.sender;

      const content = document.createElement("span");
      content.textContent = message.text;

      const time = document.createElement("small");
      time.textContent = message.time;

      messageElement.append(sender, content, time);

      messagesContainer.appendChild(messageElement);
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    });

  } catch (error) {
    console.error("Chat initialization failed:", error);
  }
}

startChat();
