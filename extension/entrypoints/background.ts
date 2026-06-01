import { defineBackground } from "wxt/utils/define-background";

export default defineBackground({
  type: "module",

  main() {
    // Listen for messages from the content script.
    // The content script extracts text and hands it here.
    // We make the fetch from the extension context (chrome-extension://)
    // rather than from the page origin — this avoids Chrome's Private
    // Network Access permission prompt.
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type !== "SEND_EXTRACTED_TEXT") return false;

      const { payload } = message;

      // Read the server URL from storage (configurable via popup)
      chrome.storage.local.get("serverUrl", (data) => {
        const serverUrl = data.serverUrl || "http://localhost:3000";

        fetch(`${serverUrl}/api/receive-text`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
          .then(async (res) => {
            if (res.ok) {
              sendResponse({ ok: true });
            } else {
              const text = await res.text();
              sendResponse({ ok: false, error: text });
            }
          })
          .catch((err: Error) => {
            sendResponse({ ok: false, error: err.message });
          });
      });

      // Return true to keep the message channel open for the async response
      return true;
    });
  },
});
