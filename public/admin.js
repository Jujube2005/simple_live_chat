const loginForm = document.getElementById("login-form");
const errorMessage = document.getElementById("login-error");

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      errorMessage.textContent = data.message || "เข้าสู่ระบบไม่สำเร็จ";
      return;
    }

    window.location.href = "/admin-dashboard.html";

  } catch (error) {
    errorMessage.textContent = "ไม่สามารถเชื่อมต่อ Server ได้";
  }
});
