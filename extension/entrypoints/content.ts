import { defineContentScript } from "wxt/utils/define-content-script";

export default defineContentScript({
  matches: ["*://page.kakao.com/content/*/viewer/*"],
  runAt: "document_idle",

  async main() {
    // Parse seriesId and chapterId from the URL early
    const match = window.location.pathname.match(
      /\/content\/(\d+)\/viewer\/(\d+)/
    );
    if (!match) {
      console.warn("[NovelTranslator] Could not parse URL:", window.location.href);
      return;
    }
    const seriesId = match[1];
    const chapterId = match[2];

    console.log("[NovelTranslator] Waiting for chapter text…");

    // Wait for the viewer to load, then auto-flip past the cover page.
    // Kakao renders text lazily — the cover comes first, and p.txt
    // elements only appear after navigating to the first text page.
    await waitForViewer(10_000);
    autoFlipCover();

    const text = await waitForText(60_000);

    if (!text) {
      console.warn("[NovelTranslator] No text found within 60 s. Try flipping past the cover page.");
      return;
    }

    // Extract chapter title from the h3 inside the shadow DOM (e.g. "121화")
    const title = extractTitle();

    console.log(
      `[NovelTranslator] Extracted ${text.split("\n").length} paragraphs from series ${seriesId}, chapter ${chapterId}${title ? ` (${title})` : ""}`
    );

    // Relay text to the background service worker, which makes the
    // fetch to localhost. This avoids Chrome's Private Network Access
    // permission prompt that appears when a content script (running in
    // the page.kakao.com context) tries to reach localhost directly.
    try {
      const response = await chrome.runtime.sendMessage({
        type: "SEND_EXTRACTED_TEXT",
        payload: {
          text,
          title,
          seriesId,
          chapterId,
          site: "kakaopage",
          sourceLanguage: "ko",
          url: window.location.href,
        },
      });

      if (response?.ok) {
        console.log("[NovelTranslator] Text sent successfully.");
      } else {
        console.error("[NovelTranslator] Failed to send text:", response?.error);
      }
    } catch (err) {
      console.error("[NovelTranslator] Could not reach background script:", err);
    }
  },
});

/**
 * Waits for the Kakao viewer shadow DOM to appear (cover page loads).
 * We need the viewer to be ready before we can simulate a flip.
 */
function waitForViewer(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const interval = setInterval(() => {
      // Look for any shadow root with Kakao reader content (h3 title = cover loaded)
      const sr = getShadowRoot();
      if (sr) {
        clearInterval(interval);
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        clearInterval(interval);
        resolve(); // Continue anyway — autoFlip will just be a no-op
      }
    }, 500);
  });
}

/**
 * Simulates flipping past the cover page by dispatching keyboard and
 * click events. Kakao's viewer responds to ArrowLeft (previous-style
 * readers scroll right-to-left) and clicks on the viewer area.
 * We try multiple approaches to maximize compatibility.
 */
function autoFlipCover(): void {
  console.log("[NovelTranslator] Auto-flipping past cover page…");

  // Approach 1: Simulate ArrowLeft key press (Kakao's reader uses left = next page)
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
  }

  // Approach 2: Click on the viewer area (left side for next page in Kakao's RTL reader)
  const sr = getShadowRoot();
  if (sr) {
    const container = sr.querySelector("div") as HTMLElement | null;
    if (container) {
      const rect = container.getBoundingClientRect();
      const clickX = rect.left + rect.width * 0.25; // Left quarter
      const clickY = rect.top + rect.height * 0.5;  // Center vertically
      container.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        clientX: clickX,
        clientY: clickY,
      }));
    }
  }
}

/**
 * Waits for p.txt elements to appear in the Kakao Shadow DOM.
 *
 * Kakao Page chapter structure:
 *   shadow host (div, no class)
 *     └── shadowRoot
 *           └── div.DC1CN
 *                 └── div.DC2CN  ← multi-column container
 *                       ├── div.cover (page 1 — cover image, no text)
 *                       ├── p.txt   (text paragraphs, appear after first flip)
 *                       └── ...
 *
 * The user must flip past the cover page. Once they do, all p.txt
 * elements are added to DC2CN in one batch by Kakao's renderer.
 */
function waitForText(timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    // Try immediately first (in case page loaded with text already visible)
    const immediate = extractText();
    if (immediate) {
      resolve(immediate);
      return;
    }

    // Poll every second. extractText() searches all shadow roots each call,
    // so it works regardless of which shadow root appears first or when.
    // Retry auto-flip every 5 seconds in case the first attempt didn't work.
    const deadline = Date.now() + timeoutMs;
    let pollCount = 0;
    const interval = setInterval(() => {
      const text = extractText();
      if (text) {
        clearInterval(interval);
        resolve(text);
        return;
      }
      pollCount++;
      if (pollCount % 5 === 0) {
        autoFlipCover(); // Retry flip every 5 seconds
      }
      if (Date.now() >= deadline) {
        clearInterval(interval);
        resolve(null);
      }
    }, 1000);
  });
}

// Returns the shadow root that contains Kakao reader content (h3 title or p.txt paragraphs).
// Searches all shadow roots rather than assuming the first one is the right one.
function getShadowRoot(): ShadowRoot | null {
  const hosts = Array.from(document.querySelectorAll("*")) as HTMLElement[];
  for (const host of hosts) {
    const sr = host.shadowRoot;
    if (!sr) continue;
    if (sr.querySelector("h3") || sr.querySelector("p.txt")) return sr;
  }
  return null;
}

/**
 * Extracts the chapter title from the h3 element in the shadow DOM.
 * e.g. "121화" → returned as-is.
 */
function extractTitle(): string | null {
  const shadowRoot = getShadowRoot();
  if (!shadowRoot) return null;
  const h3 = shadowRoot.querySelector("h3");
  return h3?.textContent?.trim() ?? null;
}

/**
 * Extracts all paragraph text from the Kakao Shadow DOM.
 * Searches every shadow root on the page for p.txt elements so it isn't
 * fooled by other elements (nav, header, etc.) that also have shadow roots.
 */
function extractText(): string | null {
  const hosts = Array.from(document.querySelectorAll("*")) as HTMLElement[];
  for (const host of hosts) {
    const sr = host.shadowRoot;
    if (!sr) continue;
    const paragraphs = Array.from(sr.querySelectorAll("p.txt")) as HTMLElement[];
    if (paragraphs.length === 0) continue;
    const lines = paragraphs
      .map((p) => p.textContent?.trim() ?? "")
      .filter((t) => t.length > 0);
    if (lines.length > 0) return lines.join("\n");
  }
  return null;
}
