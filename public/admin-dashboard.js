
const roomList = document.getElementById("room-list");
const messagesContainer = document.getElementById("admin-chat-messages");
const selectedRoomTitle = document.getElementById("selected-room-title");
const messageInput = document.getElementById("admin-message-input");
const chatForm = document.getElementById("admin-chat-form");
const sendButton = chatForm.querySelector("button");

let selectedRoomId = null;

async function checkAdminSession() {
  const response = await fetch("/api/admin/me", {
    credentials: "same-origin"
  });

  if (!response.ok) {
    window.location.href = "/admin.html";
    return false;
  }

  return true;
}

async function loadChatRooms() {
  try {
    const response = await fetch("/api/admin/chat-rooms", {
      credentials: "same-origin",
      cache: "no-store"
    });

    if (response.status === 401) {
      window.location.href = "/admin.html";
      return;
    }

    if (!response.ok) {
      throw new Error("Failed to load chat rooms");
    }

    const data = await response.json();
    roomList.replaceChildren();

    if (data.rooms.length === 0) {
      roomList.textContent = "ยังไม่มีห้องแชท";
      return;
    }

    data.rooms.forEach((room, index) => {
      const roomElement = document.createElement("button");
      roomElement.type = "button";
      roomElement.className = "room-item";

      const title = document.createElement("h3");
      title.textContent = `Customer ${index + 1}`;

      const status = document.createElement("p");
      status.textContent = `Status: ${room.status}`;

      const lastMessage = document.createElement("p");
      lastMessage.textContent = room.last_message || "ยังไม่มีข้อความ";

      roomElement.append(title, status, lastMessage);

      roomElement.addEventListener("click", () => {
        selectChatRoom(room.id, index + 1);
      });

      roomList.appendChild(roomElement);
    });
  } catch (error) {
    console.error(error);
    roomList.textContent = "ไม่สามารถโหลดรายการห้องแชทได้";
  }
}

async function selectChatRoom(roomId, customerNumber) {
  selectedRoomId = roomId;

  selectedRoomTitle.textContent = `Customer ${customerNumber}`;
  messagesContainer.textContent = "กำลังโหลดประวัติข้อความ...";

  messageInput.disabled = true;
  sendButton.disabled = true;

  try {
    const response = await fetch(
      `/api/admin/chat-rooms/${encodeURIComponent(roomId)}/messages`,
      {
        credentials: "same-origin",
        cache: "no-store"
      }
    );

    if (response.status === 401) {
      window.location.href = "/admin.html";
      return;
    }

    if (!response.ok) {
      throw new Error("Failed to load chat history");
    }

    const data = await response.json();

    messagesContainer.replaceChildren();

    if (data.messages.length === 0) {
      messagesContainer.textContent = "ยังไม่มีข้อความในห้องนี้";
    } else {
      data.messages.forEach(displayMessage);
    }

    messageInput.disabled = false;
    sendButton.disabled = false;

    messagesContainer.scrollTop = messagesContainer.scrollHeight;

  } catch (error) {
    console.error(error);
    messagesContainer.textContent = "ไม่สามารถโหลดประวัติข้อความได้";
  }
}

function displayMessage(message) {
  const messageElement = document.createElement("div");

  messageElement.className =
    message.sender_type === "admin"
      ? "message-item admin-message"
      : "message-item guest-message";

  const sender = document.createElement("strong");
  sender.textContent =
    message.sender_type === "admin" ? "Admin" : "Customer";

  const text = document.createElement("p");
  text.textContent = message.message;

  const time = document.createElement("small");
  time.textContent = new Date(message.created_at).toLocaleString("th-TH");

  messageElement.append(sender, text, time);
  messagesContainer.appendChild(messageElement);
}

document.getElementById("logout-button").addEventListener("click", async () => {
  await fetch("/api/admin/logout", {
    method: "POST",
    credentials: "same-origin"
  });

  window.location.href = "/admin.html";
});

async function initializeDashboard() {
  const authenticated = await checkAdminSession();

  if (authenticated) {
    await loadChatRooms();
  }
}

initializeDashboard();
