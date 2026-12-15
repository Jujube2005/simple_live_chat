
const roomList = document.getElementById("room-list");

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
      const roomElement = document.createElement("div");
      roomElement.className = "room-item";

      const title = document.createElement("h3");
      title.textContent = `Customer ${index + 1}`;

      const status = document.createElement("p");
      status.textContent = `Status: ${room.status}`;

      const lastMessage = document.createElement("p");
      lastMessage.textContent =
        room.last_message || "ยังไม่มีข้อความ";

      roomElement.append(title, status, lastMessage);
      roomList.appendChild(roomElement);
    });

  } catch (error) {
    console.error(error);
    roomList.textContent = "ไม่สามารถโหลดรายการห้องแชทได้";
  }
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
