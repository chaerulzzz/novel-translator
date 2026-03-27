import * as cheerio from "cheerio";
import type { SiteAdapter, ParsedUrl } from "./types";

// Handles: https://ncode.syosetu.com/{novelId}/{chapterNumber}/
const syosetsuAdapter: SiteAdapter = {
  name: "syosetu",
  displayName: "Syosetu (Ncode)",
  needsExtension: false,
  sourceLanguage: "ja",

  matchUrl(url: string): boolean {
    return url.includes("ncode.syosetu.com");
  },

  parseUrl(url: string): ParsedUrl {
    // URL shape: https://ncode.syosetu.com/n5091lx/3/
    const match = url.match(/ncode\.syosetu\.com\/([^/]+)\/(\d+)/);
    if (!match) {
      throw new Error(`Cannot parse Syosetu URL: ${url}`);
    }
    return { seriesId: match[1], chapterId: match[2] };
  },

  async fetchAndExtract(url: string): Promise<string> {
    const response = await fetch(url, {
      headers: {
        // Syosetu may block requests without a browser-like User-Agent
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch Syosetu page: ${response.status} ${response.statusText}`
      );
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Syosetu updated their HTML structure (as of 2026).
    // Text is now inside: div.js-novel-text p[id^="L"]
    // Fallback to legacy: #novel_honbun p
    const paragraphs: string[] = [];

    const newSelector = ".js-novel-text p[id]";
    const legacySelector = "#novel_honbun p";
    const selector = $(newSelector).length > 0 ? newSelector : legacySelector;

    $(selector).each((_i, el) => {
      const text = $(el).text().trim();
      if (text.length > 0) {
        paragraphs.push(text);
      }
    });

    if (paragraphs.length === 0) {
      throw new Error(
        "No text found on page. Syosetu's HTML structure may have changed again."
      );
    }

    return paragraphs.join("\n");
  },
};

export default syosetsuAdapter;
