async function checkAdminSession() {
  const response = await fetch("/api/admin/me", {
    credentials: "same-origin"
  });

  if (!response.ok) {
    window.location.href = "/admin.html";
    return;
  }
}

document.getElementById("logout-button").addEventListener("click", async () => {
  await fetch("/api/admin/logout", {
    method: "POST",
    credentials: "same-origin"
  });

  window.location.href = "/admin.html";
});

checkAdminSession();
