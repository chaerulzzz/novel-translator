import { defineContentScript } from "wxt/utils/define-content-script";

export default defineContentScript({
  // Matches Kakao Page viewer URLs
  matches: ["*://page.kakao.com/content/*/viewer/*"],
  runAt: "document_idle",

  async main() {
    // Wait for the Shadow DOM content to be decrypted and rendered.
    // Kakao decrypts lazily — we poll until paragraphs appear or timeout.
    const text = await waitForContent();

    if (!text) {
      console.warn("[NovelTranslator] No text found on this page.");
      return;
    }

    // Parse seriesId and chapterId from the URL
    // URL pattern: /content/{seriesId}/viewer/{chapterId}
    const match = window.location.pathname.match(
      /\/content\/(\d+)\/viewer\/(\d+)/
    );
    if (!match) {
      console.warn("[NovelTranslator] Could not parse URL:", window.location.href);
      return;
    }

    const seriesId = match[1];
    const chapterId = match[2];

    console.log(
      `[NovelTranslator] Extracted ${text.split("\n").length} paragraphs from series ${seriesId}, chapter ${chapterId}`
    );

    // Send the extracted text to the local web app
    try {
      const res = await fetch("http://localhost:3000/api/receive-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          seriesId,
          chapterId,
          site: "kakaopage",
          sourceLanguage: "ko",
          url: window.location.href,
        }),
      });

      if (res.ok) {
        console.log("[NovelTranslator] Text sent successfully.");
      } else {
        console.error("[NovelTranslator] Server error:", await res.text());
      }
    } catch (err) {
      console.error("[NovelTranslator] Failed to reach local web app:", err);
    }
  },
});

/**
 * Polls the Shadow DOM for paragraph text.
 * Kakao decrypts content after page load, so we wait up to 10 seconds.
 */
async function waitForContent(timeoutMs = 10_000): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const text = extractText();
    if (text) return text;
    await sleep(500);
  }

  // Last attempt
  return extractText();
}

/**
 * Extracts all paragraph text from the Kakao Page Shadow DOM.
 *
 * DOM structure:
 *   div[style*="visibility: visible"]
 *     └── (shadowRoot)
 *           └── div.DC1CN > div.DC2CN > p.txt[data-p-id]
 */
function extractText(): string | null {
  // Find the shadow host — the div with visible style that Kakao uses
  const hosts = document.querySelectorAll<HTMLElement>(
    'div[style*="visibility: visible"]'
  );

  for (const host of hosts) {
    const shadowRoot = host.shadowRoot;
    if (!shadowRoot) continue;

    const paragraphs = Array.from(shadowRoot.querySelectorAll("p.txt")) as HTMLElement[];
    if (paragraphs.length === 0) continue;

    const lines = paragraphs
      .map((p) => p.textContent?.trim() ?? "")
      .filter((t) => t.length > 0);

    if (lines.length > 0) {
      return lines.join("\n");
    }
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
