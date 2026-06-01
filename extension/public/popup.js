const input = document.getElementById("serverUrl");
const saveBtn = document.getElementById("save");
const status = document.getElementById("status");

// Load saved URL on popup open
chrome.storage.local.get("serverUrl", (data) => {
  input.value = data.serverUrl || "http://localhost:3000";
});

saveBtn.addEventListener("click", () => {
  const url = input.value.trim().replace(/\/+$/, ""); // strip trailing slashes
  if (!url) return;
  chrome.storage.local.set({ serverUrl: url }, () => {
    status.textContent = "Saved!";
    setTimeout(() => { status.textContent = ""; }, 2000);
  });
});
