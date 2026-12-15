
import { io, Socket } from "socket.io-client";

interface ChatMessage {
  id?: string;
  room_id?: string;
  sender_type?: "guest" | "admin";
  sender: string;
  text: string;
  time: string;
  message?: string;
  created_at?: string;
}

interface GuestSessionResponse {
  roomId: string;
}

interface ChatHistoryResponse {
  roomId: string;
  messages: {
    id: string;
    room_id: string;
    sender_type: "guest" | "admin";
    message: string;
    created_at: string;
  }[];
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
    // Get guest session
    const sessionResponse = await fetch("/api/guest-session", {
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!sessionResponse.ok) {
      throw new Error("Unable to get guest session");
    }

    const session: GuestSessionResponse =
      await sessionResponse.json();

    console.log("Guest Room:", session.roomId);

    // Load chat history
    const historyResponse = await fetch("/api/chat-history", {
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!historyResponse.ok) {
      throw new Error("Unable to load chat history");
    }

    const history: ChatHistoryResponse =
      await historyResponse.json();

    if (history.roomId !== session.roomId) {
      throw new Error("Chat room mismatch");
    }

    // Display old messages
    history.messages.forEach((message) => {
      displayMessage({
        sender: message.sender_type === "guest"
          ? "Customer"
          : "Admin",
        text: message.message,
        time: new Date(message.created_at).toLocaleTimeString("th-TH"),
      }, messagesContainer);
    });

    // Connect Socket.IO after history has loaded
    const socket: Socket = io({
      withCredentials: true,
    });

    socket.on("connect", () => {
      console.log("Connected:", socket.id);
    });

    socket.on("connect_error", (error) => {
      console.error("Socket connection failed:", error.message);
    });

    // Send new message
    chatForm.addEventListener("submit", (event: SubmitEvent) => {
      event.preventDefault();

      const message = messageInput.value.trim();

      if (!message || message.length > 2000) return;

      if (!socket.connected) {
        console.error("Socket is not connected");
        return;
      }

      socket.emit("chat-message", message);
      messageInput.value = "";
    });

    // Receive new messages
    socket.on("chat-message", (message: ChatMessage) => {
      displayMessage(message, messagesContainer);
    });

  } catch (error) {
    console.error("Chat initialization failed:", error);
  }
}

function displayMessage(
  message: ChatMessage,
  container: HTMLDivElement
): void {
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

  container.appendChild(messageElement);
  container.scrollTop = container.scrollHeight;
}

startChat();
