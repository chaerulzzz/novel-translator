import { defineContentScript } from "wxt/utils/define-content-script";

// Generic content script — extracts paragraph text from ANY website.
// Only activates when the URL contains the #_nt_extract hash fragment,
// which is appended by the web app when it needs the extension to bypass
// Cloudflare or other bot protection that blocks server-side fetch.

export default defineContentScript({
  matches: ["*://*/*"],
  excludeMatches: [
    "*://page.kakao.com/*",
    "*://hetushu.com/*",
    "*://www.hetushu.com/*",
    "*://m.hetushu.com/*",
    "*://hetubook.com/*",
    "*://www.hetubook.com/*",
    "*://m.hetubook.com/*",
  ],
  runAt: "document_idle",

  async main() {
    // Only extract if triggered by the web app via hash.
    // Check both location.hash AND sessionStorage — Cloudflare and similar
    // services can strip the hash via history.replaceState before this script
    // runs. The early content script (generic-early.content.ts) captures the
    // hash at document_start and saves it to sessionStorage.
    const hasHashTrigger = location.hash.includes("_nt_extract");
    const hasStorageTrigger = sessionStorage.getItem("_nt_extract") === "1";

    if (!hasHashTrigger && !hasStorageTrigger) return;

    // Clean up triggers
    sessionStorage.removeItem("_nt_extract");

    console.log("[NovelTranslator] Generic extraction triggered");

    if (hasHashTrigger) {
      const cleanHash = location.hash.replace(/_nt_extract/g, "").replace(/^#+$/, "");
      history.replaceState(null, "", location.href.split("#")[0] + cleanHash);
    }

    // Wait for the page to fully render (some sites load content dynamically)
    await sleep(3000);

    const text = extractText();

    if (!text || text.length < 100) {
      console.warn(
        "[NovelTranslator] Could not extract enough text from this page."
      );
      return;
    }

    // Derive seriesId and chapterId from the URL (same logic as server-side generic adapter)
    const parsed = new URL(location.href.split("#")[0]);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const chapterId = segments.pop() || "index";
    const seriesId = parsed.hostname + "/" + segments.join("/");

    // Detect language from extracted text
    const sourceLanguage = detectLanguage(text);

    // Extract chapter title — try to get just the chapter name, not the full page title.
    // Many novel sites use patterns like "NovelName-ChapterTitle-SiteName" or similar.
    const title = extractChapterTitle();

    console.log(
      `[NovelTranslator] Extracted ${text.length} chars, language: ${sourceLanguage}`
    );

    try {
      const response = await chrome.runtime.sendMessage({
        type: "SEND_EXTRACTED_TEXT",
        payload: {
          text,
          title,
          seriesId,
          chapterId,
          site: "generic",
          sourceLanguage,
          url: location.href,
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
 * Extracts the main paragraph text from the page.
 * Tries common content selectors first, then falls back to the largest text block.
 */
function extractText(): string | null {
  // Remove non-content elements
  const removeSelectors = [
    "script", "style", "nav", "header", "footer", "aside", "form",
    "iframe", "noscript", ".sidebar", ".menu", ".nav", ".header",
    ".footer", ".ad", ".ads", ".advertisement", ".comment", ".comments",
  ];
  // Don't actually remove — just exclude from search. Work on a clone would be
  // too heavy; instead we'll filter during extraction.
  const excludeSet = new Set<Element>();
  for (const sel of removeSelectors) {
    document.querySelectorAll(sel).forEach((el) => excludeSet.add(el));
  }

  // Try common novel/article content selectors (most specific → least specific)
  const contentSelectors = [
    // Chinese novel sites (69shuba, biquge, etc.)
    ".txtnav", "#TextContent", "#BookText", "#booktext", "#articlecontent",
    ".booktext", ".articlecontent", ".readcontent",
    // General novel selectors
    ".chapter-content", ".chapter-text", ".novel-text", ".entry-content",
    ".post-content", ".story-content", ".text-content", "#chapter-content",
    "#story", "#content", ".content",
    // Generic article selectors
    "article", '[role="main"]', "main",
  ];

  for (const selector of contentSelectors) {
    const el = document.querySelector(selector);
    if (!el) continue;
    const text = extractParagraphs(el, excludeSet);
    if (text.length > 200) return text;
  }

  // Fallback: find the container with the most paragraph text
  return findLargestTextBlock(excludeSet);
}

function extractParagraphs(container: Element, excludeSet: Set<Element>): string {
  const paragraphs: string[] = [];

  // Strategy 1: Look for <p> tags
  container.querySelectorAll("p").forEach((p) => {
    if (isInsideExcluded(p, excludeSet)) return;
    const text = (p.textContent || "").replace(/\u00A0/g, " ").trim();
    if (text && text.length > 0) paragraphs.push(text);
  });

  if (paragraphs.length > 0) return paragraphs.join("\n");

  // Strategy 2: Walk direct child nodes — handles <br><br> separated text
  // (common on Chinese novel sites like 69shuba, biquge, etc.)
  const brParagraphs = extractBrSeparatedText(container, excludeSet);
  if (brParagraphs.length > 200) return brParagraphs;

  // Strategy 3: Fall back to raw textContent split by newlines
  const rawText = container.textContent?.trim() || "";
  const lines = rawText.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 0);
  return lines.join("\n");
}

/**
 * Extracts text from containers that use <br> tags to separate paragraphs
 * instead of wrapping text in <p> tags. Walks child nodes, collecting text
 * between <br> tags and skipping ad/script elements.
 */
function extractBrSeparatedText(container: Element, excludeSet: Set<Element>): string {
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "NOSCRIPT", "H1", "H2", "H3"]);
  const paragraphs: string[] = [];
  let currentLine = "";

  function flushLine() {
    const trimmed = currentLine.trim();
    if (trimmed.length > 0) paragraphs.push(trimmed);
    currentLine = "";
  }

  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      currentLine += node.textContent || "";
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const tag = el.tagName;

      // <br> = paragraph break
      if (tag === "BR") {
        flushLine();
        continue;
      }

      // Skip ads, scripts, and excluded elements
      if (SKIP_TAGS.has(tag) || excludeSet.has(el) || isInsideExcluded(el, excludeSet)) {
        continue;
      }

      // Skip div children that look like ads (contain ad-related class/id)
      if (tag === "DIV") {
        const cls = (el.className || "") + (el.id || "");
        if (/ad|adv|sponsor|banner/i.test(cls)) continue;
      }

      // Inline elements — include their text
      if (["A", "SPAN", "EM", "STRONG", "B", "I", "U", "RUBY", "RT"].includes(tag)) {
        currentLine += el.textContent || "";
      }
    }
  }

  flushLine();
  return paragraphs.join("\n");
}

function findLargestTextBlock(excludeSet: Set<Element>): string | null {
  let bestText = "";
  let bestLength = 0;

  document.querySelectorAll("div, section, article, main").forEach((el) => {
    if (isInsideExcluded(el, excludeSet)) return;

    // Try <p>-based extraction first
    const paragraphs: string[] = [];
    el.querySelectorAll(":scope > p").forEach((p) => {
      const text = p.textContent?.trim();
      if (text && text.length > 0) paragraphs.push(text);
    });

    let joined = paragraphs.join("\n");

    // If no <p> tags, try <br>-separated text
    if (joined.length < 200) {
      const brText = extractBrSeparatedText(el, excludeSet);
      if (brText.length > joined.length) joined = brText;
    }

    if (joined.length > bestLength) {
      bestLength = joined.length;
      bestText = joined;
    }
  });

  return bestText || null;
}

function isInsideExcluded(el: Element, excludeSet: Set<Element>): boolean {
  let current: Element | null = el;
  while (current) {
    if (excludeSet.has(current)) return true;
    current = current.parentElement;
  }
  return false;
}

/**
 * Tries to extract just the chapter title from the page.
 * Looks for heading elements inside the content area first,
 * then falls back to parsing document.title by splitting on common separators.
 */
function extractChapterTitle(): string | null {
  // Try common chapter title selectors
  const titleSelectors = [
    ".txtnav h1", ".chapter-title", ".chapter-name",
    ".entry-title", ".post-title", "h1.hide720",
    "article h1", "main h1", ".content h1",
  ];
  for (const sel of titleSelectors) {
    const el = document.querySelector(sel);
    const text = el?.textContent?.trim();
    if (text && text.length > 0 && text.length < 200) return text;
  }

  // Fall back to document.title, but try to extract just the chapter part.
  // Common patterns: "NovelName - ChapterTitle - SiteName" or "ChapterTitle_SiteName"
  const pageTitle = document.title?.trim();
  if (!pageTitle) return null;

  // Split on common separators and pick the segment that looks most like a chapter title
  const segments = pageTitle.split(/[-–—_|]/).map((s) => s.trim()).filter((s) => s.length > 0);
  if (segments.length <= 1) return pageTitle;

  // Heuristic: the segment containing chapter-like patterns (第X章, Chapter, 화) is the title
  const chapterPatterns = /第.+[章话節节回]|chapter|[0-9]+[화회]|episode|ch\.\s*\d/i;
  const chapterSegment = segments.find((s) => chapterPatterns.test(s));
  if (chapterSegment) return chapterSegment;

  // Otherwise return the second segment (often the chapter title in "Novel - Chapter - Site" patterns)
  if (segments.length >= 3) return segments[1];
  return segments[0];
}

function detectLanguage(text: string): string {
  const sample = text.slice(0, 2000);
  let ko = 0, ja = 0, zh = 0;

  for (const char of sample) {
    const code = char.charCodeAt(0);
    if ((code >= 0xAC00 && code <= 0xD7AF) || (code >= 0x1100 && code <= 0x11FF)) ko++;
    if ((code >= 0x3040 && code <= 0x309F) || (code >= 0x30A0 && code <= 0x30FF)) ja++;
    if (code >= 0x4E00 && code <= 0x9FFF) zh++;
  }

  if (ko > ja && ko > zh) return "ko";
  if (ja > 0) return "ja";
  if (zh > 0) return "zh";
  return "en";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
