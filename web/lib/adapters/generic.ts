import * as cheerio from "cheerio";
import type { SiteAdapter, ParsedUrl } from "./types";

// Generic adapter — works with any public website by extracting the
// largest block of paragraph text from the page.

const genericAdapter: SiteAdapter = {
  name: "generic",
  displayName: "Generic Website",
  needsExtension: false,
  sourceLanguage: "auto",

  matchUrl(_url: string): boolean {
    // This adapter is a fallback — it matches any http/https URL.
    // It should be checked LAST in the adapter registry.
    try {
      const parsed = new URL(_url);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  },

  parseUrl(url: string): ParsedUrl {
    const parsed = new URL(url);
    // Use hostname + first path segments as seriesId to group chapters by novel.
    // e.g. "example.com/novel/123/chapter/5" → seriesId: "example.com/novel/123"
    // The last path segment is the chapterId.
    const segments = parsed.pathname.split("/").filter(Boolean);
    const chapterId = segments.pop() || "index";
    const seriesId = parsed.hostname + "/" + segments.join("/");
    return { seriesId, chapterId };
  },

  async fetchAndExtract(url: string): Promise<string> {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,zh;q=0.8,ko;q=0.7,ja;q=0.6",
        "Accept-Encoding": "gzip, deflate, br",
        "Cache-Control": "no-cache",
        Referer: new URL(url).origin + "/",
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch page: ${response.status} ${response.statusText}`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Remove non-content elements
    $("script, style, nav, header, footer, aside, form, iframe, noscript, .sidebar, .menu, .nav, .header, .footer, .ad, .ads, .advertisement, .comment, .comments").remove();

    // Try common novel/article content selectors first (most specific → least specific)
    const contentSelectors = [
      // Chinese novel sites (69shuba, biquge, etc.)
      ".txtnav", "#TextContent", "#BookText", "#booktext", "#articlecontent",
      ".booktext", ".articlecontent", ".readcontent",
      // General novel selectors
      ".chapter-content", ".chapter-text", ".novel-text",
      ".entry-content", ".post-content", ".story-content", ".text-content",
      "#chapter-content", "#story",
      // Generic article selectors
      "article", '[role="main"]', "main", ".content", "#content",
    ];

    for (const selector of contentSelectors) {
      const el = $(selector);
      if (el.length > 0) {
        const text = extractParagraphs($, el);
        if (text.length > 200) return text;
      }
    }

    // Fallback: find the container with the most paragraph text
    const text = findLargestTextBlock($);
    if (text && text.length > 100) return text;

    throw new Error(
      "Could not find readable text on this page. The site may have an unusual structure."
    );
  },
};

// Extract paragraphs from a cheerio selection.
// Handles both <p>-based and <br>-separated text (common on Chinese novel sites).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractParagraphs($: cheerio.CheerioAPI, container: cheerio.Cheerio<any>): string {
  // Strategy 1: <p> tags
  const paragraphs: string[] = [];
  container.find("p").each((_i, el) => {
    const text = $(el).text().trim();
    if (text.length > 0) paragraphs.push(text);
  });
  if (paragraphs.length > 0) return paragraphs.join("\n");

  // Strategy 2: <br>-separated text nodes (walk direct children)
  const brText = extractBrSeparatedText($, container);
  if (brText.length > 200) return brText;

  // Strategy 3: raw textContent split by newlines
  const rawText = container.text().trim();
  const lines = rawText.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 0);
  return lines.join("\n");
}

// Walks child nodes of a container, collecting text between <br> tags.
// Skips script, style, ad divs, and heading elements.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractBrSeparatedText($: cheerio.CheerioAPI, container: cheerio.Cheerio<any>): string {
  const SKIP_TAGS = new Set(["script", "style", "iframe", "noscript", "h1", "h2", "h3"]);
  const paragraphs: string[] = [];
  let currentLine = "";

  function flushLine() {
    const trimmed = currentLine.trim();
    if (trimmed.length > 0) paragraphs.push(trimmed);
    currentLine = "";
  }

  container.contents().each((_i, node) => {
    if (node.type === "text") {
      currentLine += node.data || "";
    } else if (node.type === "tag") {
      if (node.tagName === "br") {
        flushLine();
        return;
      }
      if (SKIP_TAGS.has(node.tagName)) return;
      // Skip ad-like divs
      if (node.tagName === "div") {
        const cls = ($(node).attr("class") || "") + ($(node).attr("id") || "");
        if (/ad|adv|sponsor|banner/i.test(cls)) return;
      }
      // Inline elements — include their text
      if (["a", "span", "em", "strong", "b", "i", "u", "ruby", "rt"].includes(node.tagName)) {
        currentLine += $(node).text();
      }
    }
  });

  flushLine();
  return paragraphs.join("\n");
}

// Scan all containers and find the one with the most text
function findLargestTextBlock($: cheerio.CheerioAPI): string | null {
  let bestText = "";
  let bestLength = 0;

  $("div, section, article, main").each((_i, el) => {
    // Try <p>-based extraction
    const paragraphs: string[] = [];
    $(el).find("> p").each((_j, p) => {
      const text = $(p).text().trim();
      if (text.length > 0) paragraphs.push(text);
    });

    let joined = paragraphs.join("\n");

    // If no <p> tags, try <br>-separated text
    if (joined.length < 200) {
      const brText = extractBrSeparatedText($, $(el));
      if (brText.length > joined.length) joined = brText;
    }

    if (joined.length > bestLength) {
      bestLength = joined.length;
      bestText = joined;
    }
  });

  return bestText || null;
}

export default genericAdapter;
