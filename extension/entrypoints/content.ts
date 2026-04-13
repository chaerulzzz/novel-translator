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

    console.log("[NovelTranslator] Extracting chapter text…");

    // Primary approach: fetch text directly from Kakao's CDN JSON chunks.
    // Kakao pre-fetches all content chunks (cover + prologue + chapter) as
    // JSON files from dn-img-page.kakao.com. We can find these URLs in
    // performance.getEntries() and fetch the text without any DOM interaction.
    let text = await extractFromCDN();

    // Fallback: DOM scraping (for cases where CDN approach fails)
    if (!text) {
      console.log("[NovelTranslator] CDN extraction failed, falling back to DOM…");
      await waitForViewer(10_000);
      text = await waitForText(30_000);
    }

    if (!text) {
      console.warn("[NovelTranslator] No text found. Try reloading the page.");
      return;
    }

    const title = extractTitle();

    console.log(
      `[NovelTranslator] Extracted ${text.split("\n").length} paragraphs from series ${seriesId}, chapter ${chapterId}${title ? ` (${title})` : ""}`
    );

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

// ─── CDN JSON extraction ───────────────────────────────────────────────

interface KakaoParagraph {
  id: string;
  type: string;
  text: string;
  childParagraphList: KakaoParagraph[] | null;
}

interface KakaoContentChunk {
  contentInfo: {
    chapterId: number;
    contentId: number;
    paragraphList: KakaoParagraph[];
  };
}

/**
 * Extracts chapter text from Kakao's pre-fetched CDN JSON files.
 * Kakao downloads content as numbered JSON chunks from dn-img-page.kakao.com.
 * These are already in performance.getEntries() by the time our script runs.
 *
 * Strategy:
 * 1. Find all numbered .json files from the Kakao CDN
 * 2. Fetch each, extract text from paragraphList
 * 3. Pick the largest chapter (skip cover/prologue)
 */
async function extractFromCDN(): Promise<string | null> {
  // Wait a moment for Kakao to finish fetching all content chunks
  await sleep(2000);

  const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];

  // Find all numbered JSON files from Kakao's CDN (exclude the meta file)
  const jsonUrls: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const fnMatch = entry.name.match(/filename=([^&]+\.json)/);
    if (!fnMatch) continue;
    if (fnMatch[1] === "textviewerContentMeta.json") continue;
    if (!entry.name.includes("dn-img-page.kakao")) continue;
    if (seen.has(fnMatch[1])) continue;
    seen.add(fnMatch[1]);
    jsonUrls.push(entry.name);
  }

  if (jsonUrls.length === 0) {
    console.log("[NovelTranslator] No CDN content chunks found");
    return null;
  }

  console.log(`[NovelTranslator] Found ${jsonUrls.length} CDN content chunks`);

  // Fetch all chunks and extract text, grouped by chapterId
  const chapterTexts = new Map<number, string[]>();

  for (const url of jsonUrls) {
    try {
      const resp = await fetch(url);
      const data: KakaoContentChunk = await resp.json();
      const info = data.contentInfo;
      if (!info?.paragraphList) continue;

      const texts = chapterTexts.get(info.chapterId) || [];

      for (const para of info.paragraphList) {
        const line = extractParagraphText(para);
        if (line) texts.push(line);
      }

      chapterTexts.set(info.chapterId, texts);
    } catch {
      // Skip failed fetches
    }
  }

  if (chapterTexts.size === 0) {
    console.log("[NovelTranslator] No text found in CDN chunks");
    return null;
  }

  // Combine all chapters that have text content, sorted by chapterId.
  // Skip chapterId 0 (cover image) — it only has image paragraphs.
  const allLines: string[] = [];
  const sortedIds = Array.from(chapterTexts.keys()).sort((a, b) => a - b);
  for (const id of sortedIds) {
    const texts = chapterTexts.get(id)!;
    if (id === 0 && texts.join("").length < 50) continue; // Skip cover
    allLines.push(...texts);
  }

  const combined = allLines.join("\n");
  console.log(`[NovelTranslator] CDN: ${sortedIds.length} chapters, ${allLines.length} paragraphs, ${combined.length} chars`);

  return combined.length >= 100 ? combined : null;
}

/**
 * Recursively extracts text from a Kakao paragraph node.
 * Text can be in the paragraph's own `text` field or in its children.
 */
function extractParagraphText(para: KakaoParagraph): string {
  const parts: string[] = [];

  // Skip image-only paragraphs (covers, illustrations)
  if (para.type === "IMG" || para.type === "DIV") {
    if (para.childParagraphList) {
      for (const child of para.childParagraphList) {
        if (child.type === "IMG") continue;
        const childText = extractParagraphText(child);
        if (childText) parts.push(childText);
      }
    }
    return parts.join("").trim();
  }

  // Collect own text
  if (para.text) {
    parts.push(para.text);
  }

  // Collect children's text
  if (para.childParagraphList) {
    for (const child of para.childParagraphList) {
      if (child.type === "BR") continue;
      const childText = extractParagraphText(child);
      if (childText) parts.push(childText);
    }
  }

  // Clean up &nbsp; and non-breaking spaces
  return parts.join("")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00A0/g, " ")
    .trim();
}

// ─── DOM fallback ──────────────────────────────────────────────────────

function waitForViewer(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const interval = setInterval(() => {
      const sr = getShadowRoot();
      if (sr) {
        clearInterval(interval);
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        clearInterval(interval);
        resolve();
      }
    }, 500);
  });
}

const MIN_TEXT_LENGTH = 200;

function waitForText(timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    const immediate = extractDOMText();
    if (immediate && immediate.length >= MIN_TEXT_LENGTH) {
      resolve(immediate);
      return;
    }

    console.log("[NovelTranslator] Waiting for user to flip past cover page…");

    const deadline = Date.now() + timeoutMs;
    const interval = setInterval(() => {
      const text = extractDOMText();
      if (text && text.length >= MIN_TEXT_LENGTH) {
        clearInterval(interval);
        resolve(text);
        return;
      }
      if (Date.now() >= deadline) {
        clearInterval(interval);
        resolve(null);
      }
    }, 1000);
  });
}

function getShadowRoot(): ShadowRoot | null {
  const hosts = Array.from(document.querySelectorAll("*")) as HTMLElement[];
  for (const host of hosts) {
    const sr = host.shadowRoot;
    if (!sr) continue;
    if (sr.querySelector("h3") || sr.querySelector("p")) return sr;
  }
  return null;
}

function extractTitle(): string | null {
  const shadowRoot = getShadowRoot();
  if (shadowRoot) {
    const h3 = shadowRoot.querySelector("h3");
    if (h3?.textContent?.trim()) return h3.textContent.trim();
  }

  const pageTitle = document.title?.trim();
  if (!pageTitle) return null;
  return pageTitle.replace(/\s*[|]\s*카카오페이지$/, "").trim() || null;
}

function extractDOMText(): string | null {
  const hosts = Array.from(document.querySelectorAll("*")) as HTMLElement[];
  for (const host of hosts) {
    const sr = host.shadowRoot;
    if (!sr) continue;
    const paragraphs = Array.from(sr.querySelectorAll("p")) as HTMLElement[];
    if (paragraphs.length === 0) continue;
    const lines = paragraphs
      .map((p) => {
        let text = (p.innerText || p.textContent || "").trim();
        if (!text && p.innerHTML) {
          text = p.innerHTML
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<[^>]+>/g, "")
            .trim();
        }
        text = text.replace(/&nbsp;/gi, " ").replace(/\u00A0/g, " ").trim();
        return text;
      })
      .filter((t) => t.length > 0);
    if (lines.length > 0) return lines.join("\n");
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
