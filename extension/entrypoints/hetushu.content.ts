import { defineContentScript } from "wxt/utils/define-content-script";

type VisualLine = {
  top: number;
  left: number;
  text: string;
};

export default defineContentScript({
  matches: [
    "*://hetushu.com/book/*/*.html",
    "*://www.hetushu.com/book/*/*.html",
    "*://m.hetushu.com/book/*/*.html",
    "*://hetubook.com/book/*/*.html",
    "*://www.hetubook.com/book/*/*.html",
    "*://m.hetubook.com/book/*/*.html",
  ],
  runAt: "document_idle",

  async main() {
    const hasHashTrigger = location.hash.includes("_nt_extract");
    const hasStorageTrigger = sessionStorage.getItem("_nt_extract") === "1";

    if (!hasHashTrigger && !hasStorageTrigger) return;

    sessionStorage.removeItem("_nt_extract");
    if (hasHashTrigger) {
      const cleanHash = location.hash
        .replace(/_nt_extract/g, "")
        .replace(/^#+$/, "");
      history.replaceState(null, "", location.href.split("#")[0] + cleanHash);
    }

    const text = await waitForHetushuText(15_000);
    if (!text || text.length < 100) {
      console.warn("[NovelTranslator] Could not extract Hetushu chapter text.");
      return;
    }

    const parsed = parseHetushuUrl(location.href);
    if (!parsed) {
      console.warn("[NovelTranslator] Could not parse Hetushu URL:", location.href);
      return;
    }

    const title = extractTitle();

    try {
      const response = await chrome.runtime.sendMessage({
        type: "SEND_EXTRACTED_TEXT",
        payload: {
          text,
          title,
          seriesId: parsed.seriesId,
          chapterId: parsed.chapterId,
          site: "hetushu",
          sourceLanguage: "zh",
          url: location.href,
        },
      });

      if (response?.ok) {
        console.log("[NovelTranslator] Hetushu text sent successfully.");
      } else {
        console.error(
          "[NovelTranslator] Failed to send Hetushu text:",
          response?.error
        );
      }
    } catch (err) {
      console.error("[NovelTranslator] Could not reach background script:", err);
    }
  },
});

function extractHetushuText(): string | null {
  const content = document.querySelector("#content");
  if (!content) return null;

  const lines: VisualLine[] = [];

  content.querySelectorAll(":scope > div").forEach((el) => {
    if (!(el instanceof HTMLElement)) return;

    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return;
    }

    const text = cleanText(el);
    if (!text) return;

    lines.push({
      top: Math.round(rect.top),
      left: Math.round(rect.left),
      text,
    });
  });

  const seen = new Set<string>();
  const ordered = lines
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .map((line) => line.text)
    .filter((text) => {
      if (seen.has(text)) return false;
      seen.add(text);
      return true;
    });

  return ordered.length > 0 ? ordered.join("\n") : null;
}

function isHetushuReady(): boolean {
  const content = document.querySelector("#content");
  if (!(content instanceof HTMLElement)) return false;

  const divCount = content.querySelectorAll(":scope > div").length;
  const maskCount = content.querySelectorAll(":scope > .mask").length;
  return content.hasAttribute("tabindex") && divCount > 100 && maskCount === 0;
}

async function waitForHetushuText(timeoutMs: number): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (isHetushuReady()) {
      const text = extractHetushuText();
      if (text && isLikelyCorrectHetushuOrder(text)) return text;
    }

    await sleep(500);
  }

  return null;
}

function isLikelyCorrectHetushuOrder(text: string): boolean {
  const lines = text.split("\n").filter((line) => line.trim().length > 0);
  const firstLine = lines[0] ?? "";

  if (lines.length < 20) return false;

  // Known bad initial/raw order from Hetushu's loading state. This guard is
  // intentionally narrow so other chapters are not rejected by chapter-specific
  // anchor text.
  if (firstLine.includes("你都问了多少次了")) return false;

  return true;
}

function cleanText(el: HTMLElement): string {
  const clone = el.cloneNode(true);
  if (!(clone instanceof HTMLElement)) return "";

  clone.querySelectorAll("q, var, samp, u, s").forEach((node) => node.remove());

  return (clone.innerText || clone.textContent || "")
    .replace(/https?:\/\/(?:www\.|m\.)?hetushu\.com\.com/gi, "")
    .replace(/(?:www\.|m\.)?hetushu\.com\.com/gi, "")
    .replace(/和\*图\*书/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTitle(): string | null {
  const headings = Array.from(document.querySelectorAll("#content > h2"))
    .map((el) => el.textContent?.trim())
    .filter((text): text is string => Boolean(text));

  if (headings.length > 0) return headings.join(" ");

  const pageTitle = document.title?.trim();
  if (!pageTitle) return null;
  return pageTitle.split("_").slice(1, 3).join(" ").trim() || pageTitle;
}

function parseHetushuUrl(
  url: string
): { seriesId: string; chapterId: string } | null {
  try {
    const parsed = new URL(url.split("#")[0]);
    const match = parsed.pathname.match(/\/book\/([^/]+)\/([^/?#]+)/);
    if (!match) return null;

    return {
      seriesId: `hetushu.com/book/${match[1]}`,
      chapterId: match[2],
    };
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
